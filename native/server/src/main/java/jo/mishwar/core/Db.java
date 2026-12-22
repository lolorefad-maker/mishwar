package jo.mishwar.core;

import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.ResultSetMetaData;
import java.sql.SQLException;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Supplier;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.JdbcUtils;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

/** Thin wrapper over JDBC. Every value goes through a bound parameter. */
@Component
public class Db {
    private final JdbcTemplate jdbc;
    private final TransactionTemplate tx;

    public Db(JdbcTemplate jdbc, PlatformTransactionManager manager) {
        this.jdbc = jdbc;
        this.tx = new TransactionTemplate(manager);
        // After waiting for a row lock we must see what the other request committed.
        tx.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
    }

    private static Row map(ResultSet rs, int n) throws SQLException {
        ResultSetMetaData md = rs.getMetaData();
        Row row = new Row();
        for (int i = 1; i <= md.getColumnCount(); i++) {
            Object v = JdbcUtils.getResultSetValue(rs, i);
            row.put(JdbcUtils.lookupColumnName(md, i).toLowerCase(), v instanceof BigDecimal d ? (Object) d.doubleValue() : v);
        }
        return row;
    }
    public List<Row> all(String sql, Object... args) { return jdbc.query(sql, Db::map, args); }
    public Row one(String sql, Object... args) { List<Row> r = all(sql, args); return r.isEmpty() ? null : r.get(0); }
    public boolean exists(String sql, Object... args) { return one(sql, args) != null; }
    public int count(String from, Object... args) { return one("SELECT COUNT(*) n FROM " + from, args).integer("n"); }
    public int run(String sql, Object... args) { return jdbc.update(sql, args); }

    /** Joins the current transaction when there is one. */
    public <T> T tx(Supplier<T> fn) { return tx.execute(s -> fn.get()); }

    /** insert("t", "a", 1, "b", 2) */
    public void insert(String table, Object... kv) {
        StringBuilder cols = new StringBuilder(); StringBuilder marks = new StringBuilder();
        Object[] args = new Object[kv.length / 2];
        for (int i = 0; i < args.length; i++) {
            cols.append(i == 0 ? "" : ",").append(kv[2 * i]); marks.append(i == 0 ? "?" : ",?");
            args[i] = kv[2 * i + 1];
        }
        run("INSERT INTO " + table + " (" + cols + ") VALUES (" + marks + ")", args);
    }

    public void notify(String userId, String title, String body, Map<String, Object> data) {
        insert("notifications", "id", id(), "user_id", userId, "title", title, "body", body, "data", J.write(data), "created_at", Time.now());
    }
    public static String id() { return UUID.randomUUID().toString(); }
}
