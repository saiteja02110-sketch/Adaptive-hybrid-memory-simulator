#include "database.hpp"

#include <sqlite3.h>

#include <stdexcept>

Json HistoryRecord::toJson(bool full) const {
    Json j = Json::object();
    j.set("id", static_cast<long long>(id));
    j.set("name", name);
    j.set("kind", kind);
    j.set("algorithm", algorithm);
    j.set("numFrames", numFrames);
    int accesses = 0, hits = 0, faults = 0;
    double hitRatio = 0.0;
    if (summary.isObject()) {
        accesses = static_cast<int>(summary.getInt("accesses", 0));
        hits = static_cast<int>(summary.getInt("hits", 0));
        faults = static_cast<int>(summary.getInt("faults", 0));
        hitRatio = summary.getDouble("hitRatio", 0.0);
    }
    j.set("accesses", accesses);
    j.set("hits", hits);
    j.set("faults", faults);
    j.set("hitRatio", hitRatio);
    j.set("createdAt", createdAt);
    if (full) {
        Json refs = Json::array();
        for (int r : references) refs.push(r);
        j.set("references", refs);
        j.set("summary", summary);
    }
    return j;
}

Database::Database(const std::string& path) {
    if (sqlite3_open(path.c_str(), &db_) != SQLITE_OK)
        throw std::runtime_error("Cannot open database at " + path);
    exec("CREATE TABLE IF NOT EXISTS simulations("
         "id INTEGER PRIMARY KEY AUTOINCREMENT,"
         "name TEXT NOT NULL,"
         "kind TEXT NOT NULL,"
         "algorithm TEXT NOT NULL,"
         "num_frames INTEGER NOT NULL,"
         "references_json TEXT NOT NULL,"
         "summary_json TEXT NOT NULL,"
         "created_at TEXT NOT NULL DEFAULT (datetime('now')));");
    exec("CREATE TABLE IF NOT EXISTS configurations("
         "id INTEGER PRIMARY KEY AUTOINCREMENT,"
         "config_json TEXT NOT NULL,"
         "created_at TEXT NOT NULL DEFAULT (datetime('now')));");
    exec("CREATE TABLE IF NOT EXISTS workloads("
         "id INTEGER PRIMARY KEY AUTOINCREMENT,"
         "type TEXT NOT NULL,"
         "length INTEGER NOT NULL,"
         "seed INTEGER NOT NULL,"
         "references_json TEXT NOT NULL,"
         "created_at TEXT NOT NULL DEFAULT (datetime('now')));");
    exec("CREATE TABLE IF NOT EXISTS adaptive_decisions("
         "id INTEGER PRIMARY KEY AUTOINCREMENT,"
         "simulation_id INTEGER,"
         "at_index INTEGER NOT NULL,"
         "from_algo TEXT NOT NULL,"
         "to_algo TEXT NOT NULL,"
         "reason TEXT NOT NULL,"
         "reuse_ratio REAL NOT NULL,"
         "sequential_ratio REAL NOT NULL,"
         "distinct_ratio REAL NOT NULL,"
         "fault_rate REAL NOT NULL,"
         "created_at TEXT NOT NULL DEFAULT (datetime('now')));");
}

Database::~Database() {
    if (db_) sqlite3_close(db_);
}

void Database::exec(const std::string& sql) {
    char* err = nullptr;
    if (sqlite3_exec(db_, sql.c_str(), nullptr, nullptr, &err) != SQLITE_OK) {
        std::string msg = err ? err : "SQL error";
        sqlite3_free(err);
        throw std::runtime_error("Database error: " + msg);
    }
}

static std::string refsToJson(const std::vector<int>& refs) {
    Json a = Json::array();
    for (int r : refs) a.push(r);
    return a.dump();
}

static std::vector<int> refsFromJson(const std::string& text) {
    std::vector<int> out;
    try {
        Json j = Json::parse(text);
        if (j.isArray())
            for (const auto& v : j.asArray()) out.push_back(static_cast<int>(v.asInt()));
    } catch (...) {
    }
    return out;
}

long long Database::saveSimulation(const std::string& name, const std::string& kind, const std::string& algorithm,
                                   int numFrames, const std::vector<int>& references, const Json& summary) {
    const char* sql =
        "INSERT INTO simulations(name,kind,algorithm,num_frames,references_json,summary_json) VALUES(?,?,?,?,?,?);";
    sqlite3_stmt* stmt = nullptr;
    if (sqlite3_prepare_v2(db_, sql, -1, &stmt, nullptr) != SQLITE_OK)
        throw std::runtime_error("Database error: prepare failed");
    std::string refs = refsToJson(references);
    std::string summ = summary.dump();
    sqlite3_bind_text(stmt, 1, name.c_str(), -1, SQLITE_TRANSIENT);
    sqlite3_bind_text(stmt, 2, kind.c_str(), -1, SQLITE_TRANSIENT);
    sqlite3_bind_text(stmt, 3, algorithm.c_str(), -1, SQLITE_TRANSIENT);
    sqlite3_bind_int(stmt, 4, numFrames);
    sqlite3_bind_text(stmt, 5, refs.c_str(), -1, SQLITE_TRANSIENT);
    sqlite3_bind_text(stmt, 6, summ.c_str(), -1, SQLITE_TRANSIENT);
    if (sqlite3_step(stmt) != SQLITE_DONE) {
        sqlite3_finalize(stmt);
        throw std::runtime_error("Database error: insert failed");
    }
    sqlite3_finalize(stmt);
    return sqlite3_last_insert_rowid(db_);
}

static HistoryRecord rowToRecord(sqlite3_stmt* stmt) {
    HistoryRecord r;
    r.id = sqlite3_column_int64(stmt, 0);
    auto text = [&](int col) {
        const unsigned char* t = sqlite3_column_text(stmt, col);
        return t ? reinterpret_cast<const char*>(t) : "";
    };
    r.name = text(1);
    r.kind = text(2);
    r.algorithm = text(3);
    r.numFrames = sqlite3_column_int(stmt, 4);
    r.references = refsFromJson(text(5));
    try {
        r.summary = Json::parse(text(6));
    } catch (...) {
        r.summary = Json::object();
    }
    r.createdAt = text(7);
    return r;
}

static const char* kSelect =
    "SELECT id,name,kind,algorithm,num_frames,references_json,summary_json,created_at FROM simulations";

std::vector<HistoryRecord> Database::listSimulations() {
    std::vector<HistoryRecord> out;
    sqlite3_stmt* stmt = nullptr;
    std::string sql = std::string(kSelect) + " ORDER BY id DESC;";
    if (sqlite3_prepare_v2(db_, sql.c_str(), -1, &stmt, nullptr) != SQLITE_OK) return out;
    while (sqlite3_step(stmt) == SQLITE_ROW) out.push_back(rowToRecord(stmt));
    sqlite3_finalize(stmt);
    return out;
}

bool Database::getSimulation(long long id, HistoryRecord& rec) {
    sqlite3_stmt* stmt = nullptr;
    std::string sql = std::string(kSelect) + " WHERE id=?;";
    if (sqlite3_prepare_v2(db_, sql.c_str(), -1, &stmt, nullptr) != SQLITE_OK) return false;
    sqlite3_bind_int64(stmt, 1, id);
    bool ok = false;
    if (sqlite3_step(stmt) == SQLITE_ROW) {
        rec = rowToRecord(stmt);
        ok = true;
    }
    sqlite3_finalize(stmt);
    return ok;
}

bool Database::deleteSimulation(long long id) {
    sqlite3_stmt* stmt = nullptr;
    if (sqlite3_prepare_v2(db_, "DELETE FROM simulations WHERE id=?;", -1, &stmt, nullptr) != SQLITE_OK)
        return false;
    sqlite3_bind_int64(stmt, 1, id);
    bool ok = sqlite3_step(stmt) == SQLITE_DONE && sqlite3_changes(db_) > 0;
    sqlite3_finalize(stmt);
    return ok;
}

void Database::saveConfig(const Json& config) {
    sqlite3_stmt* stmt = nullptr;
    if (sqlite3_prepare_v2(db_, "INSERT INTO configurations(config_json) VALUES(?);", -1, &stmt, nullptr) != SQLITE_OK)
        return;
    std::string text = config.dump();
    sqlite3_bind_text(stmt, 1, text.c_str(), -1, SQLITE_TRANSIENT);
    sqlite3_step(stmt);
    sqlite3_finalize(stmt);
}

void Database::saveWorkload(const std::string& type, int length, unsigned int seed,
                            const std::vector<int>& references) {
    sqlite3_stmt* stmt = nullptr;
    if (sqlite3_prepare_v2(db_, "INSERT INTO workloads(type,length,seed,references_json) VALUES(?,?,?,?);", -1,
                           &stmt, nullptr) != SQLITE_OK)
        return;
    std::string refs = refsToJson(references);
    sqlite3_bind_text(stmt, 1, type.c_str(), -1, SQLITE_TRANSIENT);
    sqlite3_bind_int(stmt, 2, length);
    sqlite3_bind_int(stmt, 3, static_cast<int>(seed));
    sqlite3_bind_text(stmt, 4, refs.c_str(), -1, SQLITE_TRANSIENT);
    sqlite3_step(stmt);
    sqlite3_finalize(stmt);
}
