// REST API entry point for the Adaptive Hybrid Paging and Segmentation
// Memory Management Simulator. All simulation logic lives in the engine
// classes; this file only validates input and translates HTTP <-> JSON.
#include <cstdlib>
#include <iostream>
#include <memory>
#include <stdexcept>

#include "database.hpp"
#include "http_server.hpp"
#include "json.hpp"
#include "memory_manager.hpp"
#include "simulation.hpp"
#include "translator.hpp"
#include "workload.hpp"

static HttpResponse jsonOk(const Json& body, int status = 200) {
    HttpResponse r;
    r.status = status;
    r.body = body.dump();
    return r;
}

static HttpResponse jsonError(int status, const std::string& message) {
    Json j = Json::object();
    j.set("error", message);
    HttpResponse r;
    r.status = status;
    r.body = j.dump();
    return r;
}

// Runs a handler converting validation exceptions into 400 responses.
template <typename F>
static HttpResponse guard(F&& fn) {
    try {
        return fn();
    } catch (const std::invalid_argument& e) {
        return jsonError(400, e.what());
    } catch (const std::exception& e) {
        return jsonError(500, e.what());
    }
}

static Json parseBody(const HttpRequest& req) {
    if (req.body.empty()) return Json::object();
    return Json::parse(req.body);
}

static std::vector<int> refsFromBody(const Json& body) {
    std::vector<int> refs;
    const Json& arr = body.at("references");
    if (arr.isArray()) {
        for (const auto& v : arr.asArray()) {
            if (!v.isNumber()) throw std::invalid_argument("Reference sequence must contain only page numbers.");
            int pg = static_cast<int>(v.asInt());
            if (pg < 0) throw std::invalid_argument("Page references must be non-negative.");
            refs.push_back(pg);
        }
    }
    return refs;
}

int main() {
    int port = 8080;
    if (const char* env = std::getenv("PORT")) port = std::atoi(env);
    std::string dbPath = "simulator.db";
    if (const char* env = std::getenv("SIM_DB")) dbPath = env;
    std::string staticRoot = "../frontend/dist";
    if (const char* env = std::getenv("SIM_STATIC")) staticRoot = env;

    auto mm = std::make_shared<MemoryManager>();
    auto db = std::make_shared<Database>(dbPath);
    AddressTranslator translator(*mm);
    HttpServer server;
    server.setStaticRoot(staticRoot);

    server.route("GET", "/api/health", [](const HttpRequest&) {
        Json j = Json::object();
        j.set("status", "ok");
        j.set("service", "adaptive-hybrid-memory-simulator");
        return jsonOk(j);
    });

    server.route("GET", "/api/state", [&](const HttpRequest&) { return jsonOk(mm->stateToJson()); });

    server.route("POST", "/api/config", [&](const HttpRequest& req) {
        return guard([&] {
            Json body = parseBody(req);
            MemoryConfig cfg;
            cfg.pageSize = static_cast<int>(body.getInt("pageSize", mm->config().pageSize));
            cfg.totalMemory = static_cast<int>(body.getInt("totalMemory", mm->config().totalMemory));
            mm->configure(cfg);
            db->saveConfig(configToJson(cfg));
            return jsonOk(mm->stateToJson());
        });
    });

    server.route("POST", "/api/reset", [&](const HttpRequest&) {
        mm->reset();
        return jsonOk(mm->stateToJson());
    });

    server.route("POST", "/api/processes", [&](const HttpRequest& req) {
        return guard([&] {
            Json body = parseBody(req);
            std::string name = body.getString("name", "");
            const Json& segs = body.at("segments");
            if (!segs.isArray() || segs.asArray().empty())
                throw std::invalid_argument("Provide at least one segment for the process.");
            std::vector<std::pair<std::string, std::pair<std::string, int>>> segDefs;
            for (const auto& s : segs.asArray()) {
                segDefs.push_back({s.getString("name", ""),
                                   {s.getString("type", "Data"), static_cast<int>(s.getInt("size", 0))}});
            }
            Process& p = mm->createProcess(name, segDefs);
            return jsonOk(processToJson(p), 201);
        });
    });

    server.route("DELETE", "/api/processes/{pid}", [&](const HttpRequest& req) {
        int pid = std::atoi(req.params.at("pid").c_str());
        if (!mm->deleteProcess(pid)) return jsonError(404, "Process not found: PID " + std::to_string(pid));
        return jsonOk(mm->stateToJson());
    });

    server.route("POST", "/api/processes/{pid}/segments", [&](const HttpRequest& req) {
        return guard([&] {
            int pid = std::atoi(req.params.at("pid").c_str());
            Json body = parseBody(req);
            Segment& s = mm->addSegment(pid, body.getString("name", ""), body.getString("type", "Data"),
                                        static_cast<int>(body.getInt("size", 0)));
            (void)s;
            return jsonOk(processToJson(*mm->findProcess(pid)), 201);
        });
    });

    server.route("PUT", "/api/processes/{pid}/segments/{segId}", [&](const HttpRequest& req) {
        return guard([&] {
            int pid = std::atoi(req.params.at("pid").c_str());
            int segId = std::atoi(req.params.at("segId").c_str());
            Json body = parseBody(req);
            if (!mm->modifySegmentSize(pid, segId, static_cast<int>(body.getInt("size", 0))))
                return jsonError(404, "Process or segment not found.");
            return jsonOk(processToJson(*mm->findProcess(pid)));
        });
    });

    server.route("DELETE", "/api/processes/{pid}/segments/{segId}", [&](const HttpRequest& req) {
        int pid = std::atoi(req.params.at("pid").c_str());
        int segId = std::atoi(req.params.at("segId").c_str());
        if (!mm->deleteSegment(pid, segId)) return jsonError(404, "Process or segment not found.");
        return jsonOk(processToJson(*mm->findProcess(pid)));
    });

    server.route("POST", "/api/allocate", [&](const HttpRequest&) {
        AllocationResult res = mm->allocateAll();
        Json j = Json::object();
        j.set("state", mm->stateToJson());
        j.set("allocatedPages", res.allocatedPages);
        j.set("unallocatedPages", res.unallocatedPages);
        j.set("message", res.message);
        return jsonOk(j);
    });

    server.route("POST", "/api/deallocate", [&](const HttpRequest&) {
        mm->deallocateAll();
        return jsonOk(mm->stateToJson());
    });

    server.route("POST", "/api/translate", [&](const HttpRequest& req) {
        return guard([&] {
            Json body = parseBody(req);
            int pid = static_cast<int>(body.getInt("pid", -1));
            int seg = static_cast<int>(body.getInt("segment", body.getInt("segId", -1)));
            int offset = static_cast<int>(body.getInt("offset", 0));
            TranslationResult r = translator.translate(pid, seg, offset);
            return jsonOk(r.toJson());
        });
    });

    server.route("POST", "/api/workloads/generate", [&](const HttpRequest& req) {
        return guard([&] {
            Json body = parseBody(req);
            std::string type = body.getString("type", "sequential");
            int length = static_cast<int>(body.getInt("length", 30));
            unsigned int seed = static_cast<unsigned int>(body.getInt("seed", 42));
            std::vector<int> refs = WorkloadGenerator::generate(type, mm->allGlobalPageIds(), length, seed);
            db->saveWorkload(type, length, seed, refs);
            Json j = Json::object();
            j.set("type", type);
            j.set("length", static_cast<int>(refs.size()));
            Json arr = Json::array();
            for (int r : refs) arr.push(r);
            j.set("references", arr);
            j.set("description", WorkloadGenerator::describe(type));
            return jsonOk(j);
        });
    });

    server.route("POST", "/api/simulate", [&](const HttpRequest& req) {
        return guard([&] {
            Json body = parseBody(req);
            std::string algorithm = body.getString("algorithm", "FIFO");
            std::vector<int> refs = refsFromBody(body);
            int numFrames = static_cast<int>(body.getInt("numFrames", mm->config().numFrames()));
            int window = static_cast<int>(body.getInt("windowSize", 20));
            double reuse = body.getDouble("reuseThreshold", 0.40);
            double seq = body.getDouble("sequentialThreshold", 0.50);
            SimulationResult r = SimulationEngine::run(algorithm, refs, numFrames, window, reuse, seq);
            return jsonOk(r.toJson());
        });
    });

    server.route("POST", "/api/compare", [&](const HttpRequest& req) {
        return guard([&] {
            Json body = parseBody(req);
            std::vector<int> refs = refsFromBody(body);
            int numFrames = static_cast<int>(body.getInt("numFrames", mm->config().numFrames()));
            int window = static_cast<int>(body.getInt("windowSize", 20));
            double reuse = body.getDouble("reuseThreshold", 0.40);
            double seq = body.getDouble("sequentialThreshold", 0.50);
            Json j = Json::object();
            for (const char* algo : {"FIFO", "LRU", "ADAPTIVE"}) {
                SimulationResult r = SimulationEngine::run(algo, refs, numFrames, window, reuse, seq);
                Json entry = r.summary.toJson();
                entry.set("algorithm", std::string(algo));
                if (std::string(algo) == "ADAPTIVE") {
                    entry.set("finalAlgorithm", r.finalAlgorithm);
                    Json dec = Json::array();
                    for (const auto& d : r.decisions) dec.push(d.toJson());
                    j.set("adaptiveDecisions", dec);
                }
                j.set(algo, entry);
            }
            int usedFrames = 0;
            {
                // Memory utilization = distinct pages touched that fit vs frames.
                SimulationResult probe = SimulationEngine::run("FIFO", refs, numFrames, window, reuse, seq);
                if (!probe.steps.empty()) {
                    int occ = 0;
                    for (int f : probe.steps.back().frames)
                        if (f >= 0) ++occ;
                    usedFrames = occ;
                }
            }
            j.set("memoryUtilization", numFrames > 0 ? static_cast<double>(usedFrames) / numFrames : 0.0);
            return jsonOk(j);
        });
    });

    server.route("POST", "/api/history", [&](const HttpRequest& req) {
        return guard([&] {
            Json body = parseBody(req);
            std::vector<int> refs = refsFromBody(body);
            Json summary = body.at("summary");
            if (!summary.isObject()) throw std::invalid_argument("A summary object is required.");
            long long id = db->saveSimulation(body.getString("name", "Untitled run"),
                                              body.getString("kind", "simulation"),
                                              body.getString("algorithm", "FIFO"),
                                              static_cast<int>(body.getInt("numFrames", 0)), refs, summary);
            HistoryRecord rec;
            db->getSimulation(id, rec);
            Json j = Json::object();
            j.set("id", static_cast<long long>(id));
            j.set("createdAt", rec.createdAt);
            return jsonOk(j, 201);
        });
    });

    server.route("GET", "/api/history", [&](const HttpRequest&) {
        Json arr = Json::array();
        for (const auto& rec : db->listSimulations()) arr.push(rec.toJson(false));
        return jsonOk(arr);
    });

    server.route("GET", "/api/history/{id}", [&](const HttpRequest& req) {
        long long id = std::atoll(req.params.at("id").c_str());
        HistoryRecord rec;
        if (!db->getSimulation(id, rec)) return jsonError(404, "History record not found.");
        return jsonOk(rec.toJson(true));
    });

    server.route("DELETE", "/api/history/{id}", [&](const HttpRequest& req) {
        long long id = std::atoll(req.params.at("id").c_str());
        if (!db->deleteSimulation(id)) return jsonError(404, "History record not found.");
        Json j = Json::object();
        j.set("deleted", true);
        return jsonOk(j);
    });

    std::cout << "Adaptive Hybrid Memory Simulator backend starting on port " << port << "...\n";
    if (!server.listen(port)) {
        std::cerr << "Failed to bind port " << port << ". Is another instance running?\n";
        return 1;
    }
    return 0;
}
