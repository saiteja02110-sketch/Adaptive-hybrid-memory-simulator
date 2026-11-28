// Automated tests for the C++ simulation engine. Every expected value below
// was computed by hand from the algorithm definitions (the FIFO/LRU fault
// counts use the classic Silberschatz reference string). The test binary
// exits non-zero if any check fails.
#include <cstdio>
#include <filesystem>
#include <string>
#include <vector>

#include "database.hpp"
#include "memory_manager.hpp"
#include "simulation.hpp"
#include "translator.hpp"
#include "workload.hpp"

static int g_failures = 0;
static int g_checks = 0;

#define CHECK(cond)                                                                              \
    do {                                                                                         \
        ++g_checks;                                                                              \
        if (!(cond)) {                                                                           \
            ++g_failures;                                                                        \
            std::printf("FAIL %s:%d  %s\n", __FILE__, __LINE__, #cond);                          \
        }                                                                                        \
    } while (0)

#define CHECK_EQ(a, b)                                                                           \
    do {                                                                                         \
        ++g_checks;                                                                              \
        if (!((a) == (b))) {                                                                     \
            ++g_failures;                                                                        \
            std::printf("FAIL %s:%d  %s == %s\n", __FILE__, __LINE__, #a, #b);                   \
        }                                                                                        \
    } while (0)

static MemoryConfig testConfig() {
    MemoryConfig c;
    c.pageSize = 1024;
    c.totalMemory = 16384;  // 16 frames
    return c;
}

static void testProcessAndSegmentCreation() {
    MemoryManager mm(testConfig());
    Process& p = mm.createProcess("P1", {{"Code", {"Code", 4096}}, {"Data", {"Data", 2048}}});
    CHECK_EQ(p.pid, 1);
    CHECK_EQ((int)p.segments.size(), 2);
    CHECK_EQ(p.segments[0].numPages(), 4);   // 4096 / 1024
    CHECK_EQ(p.segments[1].numPages(), 2);   // 2048 / 1024
    CHECK_EQ(mm.totalPages(), 6);
    CHECK_EQ(mm.totalSegments(), 2);
    // Global page ids are unique across segments.
    CHECK(p.segments[0].pageTable[0].globalId != p.segments[1].pageTable[0].globalId);
    // Segment with a non-multiple size rounds up: 2500 bytes -> 3 pages.
    Segment& s = mm.addSegment(p.pid, "Heap", "Heap", 2500);
    CHECK_EQ(s.numPages(), 3);
    // Modify segment size: 1024 bytes -> 1 page.
    CHECK(mm.modifySegmentSize(p.pid, s.segId, 1024));
    const Process* after = mm.findProcess(p.pid);
    CHECK_EQ(after->findSegment(s.segId)->numPages(), 1);
    // Invalid configurations are rejected.
    bool threw = false;
    try {
        mm.createProcess("Bad", {{"Code", {"Code", 0}}});
    } catch (const std::invalid_argument&) {
        threw = true;
    }
    CHECK(threw);
    threw = false;
    try {
        MemoryConfig bad;
        bad.pageSize = 1000;
        bad.totalMemory = 16384;  // not a multiple
        mm.configure(bad);
    } catch (const std::invalid_argument&) {
        threw = true;
    }
    CHECK(threw);
}

static void testAllocationLimits() {
    MemoryConfig c;
    c.pageSize = 1024;
    c.totalMemory = 4096;  // only 4 frames
    MemoryManager mm(c);
    mm.createProcess("Big", {{"Code", {"Code", 8192}}});  // 8 pages
    AllocationResult r = mm.allocateAll();
    CHECK_EQ(r.allocatedPages, 4);
    CHECK_EQ(r.unallocatedPages, 4);
    CHECK_EQ(mm.allocatedFrames(), 4);
    mm.deallocateAll();
    CHECK_EQ(mm.allocatedFrames(), 0);
}

static void testTranslation() {
    MemoryManager mm(testConfig());
    Process& p = mm.createProcess("P1", {{"Code", {"Code", 4096}}, {"Data", {"Data", 2048}}});
    AddressTranslator tr(mm);

    // Page fault on first access, then resident.
    TranslationResult r1 = tr.translate(p.pid, 0, 1500);
    CHECK(r1.status == "page_fault_loaded");
    CHECK_EQ(r1.page, 1);          // 1500 / 1024
    CHECK_EQ(r1.displacement, 476);  // 1500 % 1024
    CHECK_EQ(r1.frame, 0);         // first free frame
    CHECK(r1.hasPhysical);
    CHECK_EQ(r1.physicalAddress, 476);  // 0*1024 + 476
    CHECK(r1.steps.size() >= 5);

    TranslationResult r2 = tr.translate(p.pid, 0, 1500);
    CHECK(r2.status == "ok");
    CHECK_EQ(r2.physicalAddress, 476);

    // After bulk allocation, offset 0 of Code sits in frame 0.
    mm.allocateAll();
    TranslationResult r3 = tr.translate(p.pid, 0, 0);
    CHECK(r3.status == "ok");
    CHECK_EQ(r3.frame, 0);
    CHECK_EQ(r3.physicalAddress, 0);
    // Data segment starts after Code's 4 pages -> frame 4.
    TranslationResult r4 = tr.translate(p.pid, 1, 10);
    CHECK(r4.status == "ok");
    CHECK_EQ(r4.frame, 4);
    CHECK_EQ(r4.physicalAddress, 4 * 1024 + 10);

    // Errors.
    CHECK(tr.translate(999, 0, 0).status == "invalid_process");
    CHECK(tr.translate(p.pid, 99, 0).status == "invalid_segment");
    CHECK(tr.translate(p.pid, 0, 4096).status == "segment_limit_exceeded");  // offset == size
    CHECK(tr.translate(p.pid, 0, 99999).status == "segment_limit_exceeded");
}

static void testFifoLru() {
    // Classic Silberschatz string, 3 frames: FIFO = 15 faults, LRU = 12 faults.
    std::vector<int> refs = {7, 0, 1, 2, 0, 3, 0, 4, 2, 3, 0, 3, 2, 1, 2, 0, 1, 7, 0, 1};
    SimulationResult fifo = SimulationEngine::run("FIFO", refs, 3);
    CHECK_EQ(fifo.summary.accesses, 20);
    CHECK_EQ(fifo.summary.faults, 15);
    CHECK_EQ(fifo.summary.hits, 5);
    SimulationResult lru = SimulationEngine::run("LRU", refs, 3);
    CHECK_EQ(lru.summary.faults, 12);
    CHECK_EQ(lru.summary.hits, 8);

    // Small hand-checked case: 1,2,3,1 with 3 frames -> 3 faults, 1 hit.
    SimulationResult small = SimulationEngine::run("FIFO", {1, 2, 3, 1}, 3);
    CHECK_EQ(small.summary.faults, 3);
    CHECK_EQ(small.summary.hits, 1);
    CHECK(small.steps[3].hit);
    CHECK_EQ(small.summary.replacements, 0);
    // One more distinct page forces exactly one replacement, evicting page 1 (FIFO).
    SimulationResult repl = SimulationEngine::run("FIFO", {1, 2, 3, 1, 4}, 3);
    CHECK_EQ(repl.summary.replacements, 1);
    CHECK_EQ(repl.steps[4].evicted, 1);
    // LRU evicts the least recently used: after 1,2,3,1 the LRU page is 2.
    SimulationResult replLru = SimulationEngine::run("LRU", {1, 2, 3, 1, 4}, 3);
    CHECK_EQ(replLru.steps[4].evicted, 2);

    // Metrics: hit ratio of {1,2,3,1} is exactly 0.25.
    CHECK(small.summary.hitRatio() == 0.25);
    CHECK(small.summary.faultRatio() == 0.75);

    // Reproducibility: same input -> identical steps.
    SimulationResult again = SimulationEngine::run("LRU", refs, 3);
    CHECK_EQ(again.summary.faults, lru.summary.faults);
    CHECK(again.steps[7].frames == lru.steps[7].frames);
}

static void testAdaptive() {
    // Alternating hot pages: reuse ratio over a 10-ref window is 0.8 -> LRU.
    std::vector<int> hot;
    for (int i = 0; i < 30; ++i) hot.push_back(i % 2 == 0 ? 1 : 2);
    SimulationResult ad = SimulationEngine::run("ADAPTIVE", hot, 3, 10, 0.40, 0.50);
    CHECK(!ad.decisions.empty());
    CHECK(ad.decisions[0].to == "LRU");
    CHECK(ad.finalAlgorithm == "LRU");
    CHECK(ad.decisions[0].reuseRatio > 0.79);

    // Pure sequential stream: sequential ratio 1.0 -> FIFO.
    std::vector<int> seq;
    for (int i = 0; i < 30; ++i) seq.push_back(i);
    SimulationResult ad2 = SimulationEngine::run("ADAPTIVE", seq, 4, 10, 0.40, 0.50);
    CHECK(!ad2.decisions.empty());
    CHECK(ad2.decisions[0].to == "FIFO");
    CHECK(ad2.decisions[0].sequentialRatio == 1.0);
}

static void testWorkloads() {
    std::vector<int> pages = {0, 1, 2};
    auto s1 = WorkloadGenerator::generate("sequential", pages, 5, 42);
    CHECK((s1 == std::vector<int>{0, 1, 2, 0, 1}));
    auto r1 = WorkloadGenerator::generate("random", pages, 50, 7);
    auto r2 = WorkloadGenerator::generate("random", pages, 50, 7);
    CHECK(r1 == r2);  // seeded reproducibility
    for (int v : r1) CHECK(v >= 0 && v <= 2);
    auto mixed = WorkloadGenerator::generate("mixed", pages, 40, 3);
    CHECK_EQ((int)mixed.size(), 40);
    bool threw = false;
    try {
        WorkloadGenerator::generate("random", {}, 10, 1);
    } catch (const std::invalid_argument&) {
        threw = true;
    }
    CHECK(threw);
}

static void testProcessIsolation() {
    MemoryManager mm(testConfig());
    int aPid = mm.createProcess("A", {{"Code", {"Code", 2048}}}).pid;
    int bPid = mm.createProcess("B", {{"Code", {"Code", 2048}}}).pid;
    mm.allocateAll();
    CHECK_EQ(mm.allocatedFrames(), 4);
    // Deleting A frees only A's frames; B's pages stay resident.
    CHECK(mm.deleteProcess(aPid));
    CHECK_EQ(mm.allocatedFrames(), 2);
    const Process* bb = mm.findProcess(bPid);
    CHECK(bb != nullptr);
    CHECK(bb->segments[0].pageTable[0].present);
    CHECK(mm.findProcess(aPid) == nullptr);
}

static void testDatabase() {
    std::string path = (std::filesystem::temp_directory_path() / "sim_test_db.sqlite").string();
    std::error_code ec;
    std::filesystem::remove(path, ec);
    {
        Database db(path);
        Json summary = Json::object();
        summary.set("accesses", 4);
        summary.set("hits", 1);
        summary.set("faults", 3);
        summary.set("hitRatio", 0.25);
        long long id = db.saveSimulation("unit-test", "simulation", "FIFO", 3, {1, 2, 3, 1}, summary);
        CHECK(id > 0);
        auto list = db.listSimulations();
        CHECK_EQ((int)list.size(), 1);
        HistoryRecord rec;
        CHECK(db.getSimulation(id, rec));
        CHECK(rec.name == "unit-test");
        CHECK((rec.references == std::vector<int>{1, 2, 3, 1}));
        CHECK(db.deleteSimulation(id));
        CHECK_EQ((int)db.listSimulations().size(), 0);
    }
    std::filesystem::remove(path, ec);
}

int main() {
    testProcessAndSegmentCreation();
    testAllocationLimits();
    testTranslation();
    testFifoLru();
    testAdaptive();
    testWorkloads();
    testProcessIsolation();
    testDatabase();
    std::printf("%d checks, %d failure(s)\n", g_checks, g_failures);
    if (g_failures == 0) std::printf("ALL TESTS PASSED\n");
    return g_failures == 0 ? 0 : 1;
}
