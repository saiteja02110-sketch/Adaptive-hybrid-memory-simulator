// MemoryManager: owns the memory configuration, the process/segment tables
// and the physical frame array for Module 1 (configuration & allocation).
#pragma once

#include <string>
#include <vector>

#include "models.hpp"

struct AllocationResult {
    int allocatedPages = 0;
    int unallocatedPages = 0;
    std::string message;
};

class MemoryManager {
public:
    explicit MemoryManager(MemoryConfig cfg = MemoryConfig{});

    // Configuration. Changing the configuration rebuilds physical memory and
    // clears all processes, because page tables depend on the page size.
    void configure(const MemoryConfig& cfg);
    const MemoryConfig& config() const { return config_; }

    // Process / segment management.
    // Throws std::invalid_argument with a user-facing message on bad input.
    Process& createProcess(const std::string& name,
                           const std::vector<std::pair<std::string, std::pair<std::string, int>>>& segments);
    bool deleteProcess(int pid);
    Process* findProcess(int pid);
    const Process* findProcess(int pid) const;
    Segment& addSegment(int pid, const std::string& name, const std::string& type, int size);
    bool modifySegmentSize(int pid, int segId, int newSize);
    bool deleteSegment(int pid, int segId);

    // Bulk allocation: load every page of every process (in pid/segment/page
    // order) into free frames until physical memory is full.
    AllocationResult allocateAll();
    void deallocateAll();
    void reset();  // clears processes and frames, keeps configuration

    // Frame-level operations used by the address translator (demand paging).
    // Loads the given page, evicting the earliest-loaded resident page (FIFO)
    // when no frame is free. Returns the frame number used.
    int loadPageDemand(int pid, int segId, int page);
    void evictPage(int globalId);  // mark a page not-present and free its frame

    const std::vector<Process>& processes() const { return processes_; }
    const std::vector<Frame>& frames() const { return frames_; }
    int allocatedFrames() const;
    int totalSegments() const;
    int totalPages() const;
    std::vector<int> allGlobalPageIds() const;

    Json stateToJson() const;

private:
    void rebuildFrames();
    void buildPageTable(Segment& seg) const;
    void resizePageTable(Segment& seg) const;
    Frame* findFrameByGlobalId(int globalId);
    PageTableEntry* findEntry(int globalId);

    MemoryConfig config_;
    std::vector<Process> processes_;
    std::vector<Frame> frames_;
    int nextPid_ = 1;
    int nextGlobalId_ = 0;
    long long loadCounter_ = 0;
};
