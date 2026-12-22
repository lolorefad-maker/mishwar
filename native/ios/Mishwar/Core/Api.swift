import Foundation
import Security

struct ApiError: LocalizedError { let status: Int; let message: String; var errorDescription: String? { message } }

/// Kept only on this iPhone: not in backups and not moved to a new phone.
enum Keychain {
    private static func query(_ key: String) -> [CFString: Any] { [kSecClass: kSecClassGenericPassword, kSecAttrService: "jo.mishwar.app", kSecAttrAccount: key] }
    static func get(_ key: String) -> String? {
        var q = query(key); q[kSecReturnData] = true; q[kSecMatchLimit] = kSecMatchLimitOne
        var out: CFTypeRef?
        guard SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess, let data = out as? Data else { return nil }
        return String(data: data, encoding: .utf8)
    }
    static func set(_ key: String, _ value: String?) {
        SecItemDelete(query(key) as CFDictionary)
        guard let value else { return }
        var q = query(key); q[kSecValueData] = Data(value.utf8); q[kSecAttrAccessible] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
        SecItemAdd(q as CFDictionary, nil)
    }
}

/// Nil values are left out of the request. Use NSNull() to clear a value on the server.
typealias Json = [String: Any?]

@MainActor final class Api {
    private let base: String
    private let http: URLSession
    private var access: String?
    private var refreshing: Task<Bool, Never>?
    var onSignedOut: () -> Void = {}

    init(base: String) {
        self.base = base
        let c = URLSessionConfiguration.ephemeral // answers can hold private data: nothing is written to disk
        c.timeoutIntervalForRequest = 90
        http = URLSession(configuration: c)
    }
    var refreshToken: String? { Keychain.get("refresh") }
    func save(_ t: Tokens) { access = t.accessToken; Keychain.set("refresh", t.refreshToken) }
    func clear() { access = nil; Keychain.set("refresh", nil) }
    func restore() async -> Bool { await refresh(stale: nil) }

    /// One refresh at a time: using the same token twice would look like theft and end the session.
    private func refresh(stale: String?) async -> Bool {
        if let running = refreshing { return await running.value }
        if access != stale { return access != nil }
        guard let token = refreshToken else { return false }
        let work = Task { () -> Bool in
            do {
                let data = try await self.send("POST", "/v1/auth/refresh", try Self.json(["refreshToken": token]), "application/json", nil, [:])
                self.save(try JSONDecoder().decode(Tokens.self, from: data)); return true
            } catch let e as ApiError { if e.status == 401 { self.clear() }; return false } catch { return false }
        }
        refreshing = work
        let ok = await work.value
        refreshing = nil
        return ok
    }

    private static let open: Set<String> = ["/v1/auth/login", "/v1/auth/register", "/v1/auth/apple", "/v1/auth/mfa", "/v1/auth/refresh"]
    private func raw(_ method: String, _ path: String, _ data: Data?, _ type: String, _ headers: [String: String]) async throws -> Data {
        let used = access
        do { return try await send(method, path, data, type, used, headers) } catch let e as ApiError where e.status == 401 && !Self.open.contains(path) {
            guard await refresh(stale: used) else { if access == nil { onSignedOut() }; throw e }
            return try await send(method, path, data, type, access, headers)
        }
    }

    private func send(_ method: String, _ path: String, _ data: Data?, _ type: String, _ token: String?, _ headers: [String: String]) async throws -> Data {
        guard let url = URL(string: base + path) else { throw ApiError(status: 0, message: "Bad address") }
        var r = URLRequest(url: url); r.httpMethod = method; r.httpBody = data
        if data != nil { r.setValue(type, forHTTPHeaderField: "Content-Type") }
        if let token { r.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }
        for (k, v) in headers { r.setValue(v, forHTTPHeaderField: k) }
        let answer: (Data, URLResponse)
        do { answer = try await http.data(for: r) } catch {
            if Task.isCancelled { throw CancellationError() }
            throw ApiError(status: 0, message: L("ما في اتصال. تأكد من الإنترنت وحاول مرة ثانية.", "No connection. Check your internet and try again."))
        }
        let code = (answer.1 as? HTTPURLResponse)?.statusCode ?? 0
        if (200..<300).contains(code) { return answer.0 }
        struct Problem: Decodable { struct Field: Decodable { let path: String; let message: String }; let error: String?; let fields: [Field]? }
        let p = try? JSONDecoder().decode(Problem.self, from: answer.0)
        let fields = p?.fields?.map { "\($0.path): \($0.message)" }.joined(separator: "\n") ?? ""
        throw ApiError(status: code, message: fields.isEmpty ? (p?.error ?? S.error()) : fields)
    }
    private static func json(_ body: Json) throws -> Data { try JSONSerialization.data(withJSONObject: body.compactMapValues(filled)) }
    /// Drops empty optionals, also when one is wrapped inside another.
    private static func filled(_ value: Any?) -> Any? {
        guard let value else { return nil }
        let m = Mirror(reflecting: value)
        return m.displayStyle == .optional ? m.children.first.flatMap { filled($0.value) } : value
    }

    @discardableResult func call(_ method: String, _ path: String, _ body: Json? = nil, headers: [String: String] = [:]) async throws -> Data {
        var data: Data?
        if let body { data = try Self.json(body) }
        return try await raw(method, path, data, "application/json", headers)
    }
    func get<A: Decodable>(_ path: String) async throws -> A { try decode(await call("GET", path)) }
    func post<A: Decodable>(_ path: String, _ body: Json = [:], headers: [String: String] = [:]) async throws -> A { try decode(await call("POST", path, body, headers: headers)) }
    func remove<A: Decodable>(_ path: String) async throws -> A { try decode(await call("DELETE", path)) }
    private func decode<A: Decodable>(_ data: Data) throws -> A { try JSONDecoder().decode(A.self, from: data) }

    func upload(_ path: String, _ fields: [String: String], _ photos: [(String, Data)]) async throws {
        let mark = "mishwar-\(UUID().uuidString)"; var data = Data()
        for (k, v) in fields { data.append(Data("--\(mark)\r\nContent-Disposition: form-data; name=\"\(k)\"\r\n\r\n\(v)\r\n".utf8)) }
        for (i, photo) in photos.enumerated() {
            data.append(Data("--\(mark)\r\nContent-Disposition: form-data; name=\"\(photo.0)\"; filename=\"\(i).jpg\"\r\nContent-Type: image/jpeg\r\n\r\n".utf8)); data.append(photo.1); data.append(Data("\r\n".utf8))
        }
        data.append(Data("--\(mark)--\r\n".utf8))
        _ = try await raw("POST", path, data, "multipart/form-data; boundary=\(mark)", [:])
    }
}
