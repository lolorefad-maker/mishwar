import AVFoundation
import CoreLocation
import LocalAuthentication
import SwiftUI

/// Face ID, Touch ID or the phone's passcode.
func canAuthenticate() -> Bool { LAContext().canEvaluatePolicy(.deviceOwnerAuthentication, error: nil) }
func authenticate(_ reason: String) async -> Bool { (try? await LAContext().evaluatePolicy(.deviceOwnerAuthentication, localizedReason: reason)) ?? false }

/// Shrinks a photo to 1800 px and rewrites it. This also drops hidden data such as where it was taken.
func prepare(_ image: UIImage) -> Data? {
    let k = min(1, 1800 / max(image.size.width, image.size.height)); let size = CGSize(width: image.size.width * k, height: image.size.height * k)
    let format = UIGraphicsImageRendererFormat(); format.scale = 1
    return UIGraphicsImageRenderer(size: size, format: format).image { _ in image.draw(in: CGRect(origin: .zero, size: size)) }.jpegData(compressionQuality: 0.8)
}

/// Current position once, or nil when not allowed or after 6 seconds. Never blocks a report or a pick-up.
@MainActor final class Locator: NSObject, CLLocationManagerDelegate {
    private let manager = CLLocationManager()
    private var waiting: CheckedContinuation<CLLocationCoordinate2D?, Never>?
    private var round = 0
    func position() async -> CLLocationCoordinate2D? {
        guard waiting == nil else { return nil }
        manager.delegate = self
        return await withCheckedContinuation { c in
            waiting = c
            switch manager.authorizationStatus {
            case .notDetermined: manager.requestWhenInUseAuthorization()
            case .authorizedWhenInUse, .authorizedAlways: find()
            default: finish(nil)
            }
        }
    }
    private func find() { round += 1; let mine = round; manager.requestLocation(); Task { try? await Task.sleep(for: .seconds(6)); if mine == self.round { self.finish(nil) } } }
    private func finish(_ p: CLLocationCoordinate2D?) { waiting?.resume(returning: p); waiting = nil }
    nonisolated func locationManagerDidChangeAuthorization(_ m: CLLocationManager) {
        let status = m.authorizationStatus
        Task { @MainActor in
            guard self.waiting != nil, status != .notDetermined else { return }
            if status == .authorizedWhenInUse || status == .authorizedAlways { self.find() } else { self.finish(nil) }
        }
    }
    nonisolated func locationManager(_ m: CLLocationManager, didUpdateLocations l: [CLLocation]) { let p = l.last?.coordinate; Task { @MainActor in self.finish(p) } }
    nonisolated func locationManager(_ m: CLLocationManager, didFailWithError error: Error) { Task { @MainActor in self.finish(nil) } }
}

/// The iPhone camera. Photos go straight to the app, not to the photo library.
struct Camera: UIViewControllerRepresentable {
    var front = false
    let onPhoto: (UIImage) -> Void
    @Environment(\.dismiss) private var dismiss
    static var available: Bool { UIImagePickerController.isSourceTypeAvailable(.camera) }
    func makeUIViewController(context: Context) -> UIImagePickerController {
        let c = UIImagePickerController(); c.delegate = context.coordinator
        if Self.available { c.sourceType = .camera; c.cameraDevice = front ? .front : .rear } // the simulator has no camera, so it opens the library
        return c
    }
    func updateUIViewController(_ c: UIImagePickerController, context: Context) {}
    func makeCoordinator() -> Coordinator { Coordinator(self) }
    final class Coordinator: NSObject, UIImagePickerControllerDelegate, UINavigationControllerDelegate {
        private let parent: Camera
        init(_ parent: Camera) { self.parent = parent }
        func imagePickerController(_ p: UIImagePickerController, didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]) { if let i = info[.originalImage] as? UIImage { parent.onPhoto(i) }; parent.dismiss() }
        func imagePickerControllerDidCancel(_ p: UIImagePickerController) { parent.dismiss() }
    }
}
