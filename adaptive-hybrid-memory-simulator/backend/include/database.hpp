// Database: thin SQLite wrapper (vendored amalgamation) persisting
// simulation history, configurations and workload definitions.
#pragma once

#include <string>
#include <vector>

#include "json.hpp"

struct sqlite3;

struct HistoryRecord {
    long long id = 0;
    std::string name;
    std::string kind;  // simulation | comparison
    std::string algorithm;
    int numFrames = 0;
    std::vector<int> references;
    Json summary;  // parsed summary (or comparison) object
    std::string createdAt;

    Json toJson(bool full) const;
};

class Database {
public:
    explicit Database(const std::string& path);
    ~Database();
    Database(const Database&) = delete;
    Database& operator=(const Database&) = delete;

    long long saveSimulation(const std::string& name, const std::string& kind, const std::string& algorithm,
                             int numFrames, const std::vector<int>& references, const Json& summary);
    std::vector<HistoryRecord> listSimulations();
    bool getSimulation(long long id, HistoryRecord& out);
    bool deleteSimulation(long long id);

    void saveConfig(const Json& config);
    void saveWorkload(const std::string& type, int length, unsigned int seed, const std::vector<int>& references);

private:
    void exec(const std::string& sql);
    sqlite3* db_ = nullptr;
};
