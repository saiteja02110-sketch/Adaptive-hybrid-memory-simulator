#include "memory_manager.hpp"

#include <algorithm>
#include <stdexcept>

MemoryManager::MemoryManager(MemoryConfig cfg) : config_(cfg) { rebuildFrames(); }

void MemoryManager::rebuildFrames() {
    frames_.clear();
    int n = config_.numFrames();
    for (int i = 0; i < n; ++i) {
        Frame f;
        f.number = i;
        frames_.push_back(f);
    }
}

void MemoryManager::configure(const MemoryConfig& cfg) {
    if (cfg.pageSize <= 0) throw std::invalid_argument("Page size must be positive.");
    if (cfg.totalMemory <= 0) throw std::invalid_argument("Total memory must be positive.");
    if (cfg.totalMemory % cfg.pageSize != 0)
        throw std::invalid_argument("Total memory must be an exact multiple of the page size.");
    if (cfg.numFrames() < 1) throw std::invalid_argument("Configuration yields zero frames.");
    if (cfg.numFrames() > 4096) throw std::invalid_argument("Frame count too large (max 4096).");
    config_ = cfg;
    processes_.clear();
    nextPid_ = 1;
    nextGlobalId_ = 0;
    loadCounter_ = 0;
    rebuildFrames();
}

void MemoryManager::reset() {
    processes_.clear();
    nextPid_ = 1;
    nextGlobalId_ = 0;
    loadCounter_ = 0;
    rebuildFrames();
}

void MemoryManager::buildPageTable(Segment& seg) const {
    seg.pageTable.clear();
    int pages = (seg.size + config_.pageSize - 1) / config_.pageSize;
    for (int i = 0; i < pages; ++i) {
        PageTableEntry e;
        e.page = i;
        seg.pageTable.push_back(e);
    }
}

void MemoryManager::resizePageTable(Segment& seg) const {
    int pages = (seg.size + config_.pageSize - 1) / config_.pageSize;
    int old = static_cast<int>(seg.pageTable.size());
    if (pages < old) {
        seg.pageTable.resize(static_cast<size_t>(pages));
    } else {
        for (int i = old; i < pages; ++i) {
            PageTableEntry e;
            e.page = i;
            seg.pageTable.push_back(e);
        }
    }
    for (int i = 0; i < static_cast<int>(seg.pageTable.size()); ++i) seg.pageTable[i].page = i;
}

Process& MemoryManager::createProcess(
    const std::string& name,
    const std::vector<std::pair<std::string, std::pair<std::string, int>>>& segments) {
    if (name.empty()) throw std::invalid_argument("Process name must not be empty.");
    if (segments.empty()) throw std::invalid_argument("A process needs at least one segment.");
    Process p;
    p.pid = nextPid_++;
    p.name = name;
    int segId = 0;
    for (const auto& s : segments) {
        const std::string& segName = s.first;
        const std::string& segType = s.second.first;
        int segSize = s.second.second;
        if (segName.empty()) throw std::invalid_argument("Segment name must not be empty.");
        if (segSize <= 0) throw std::invalid_argument("Segment size must be positive (segment '" + segName + "').");
        Segment seg;
        seg.segId = segId++;
        seg.name = segName;
        seg.type = segType.empty() ? "Data" : segType;
        seg.size = segSize;
        buildPageTable(seg);
        for (auto& e : seg.pageTable) e.globalId = nextGlobalId_++;
        p.segments.push_back(std::move(seg));
    }
    processes_.push_back(std::move(p));
    return processes_.back();
}

bool MemoryManager::deleteProcess(int pid) {
    auto it = std::find_if(processes_.begin(), processes_.end(),
                           [&](const Process& p) { return p.pid == pid; });
    if (it == processes_.end()) return false;
    // Free any frames held by this process.
    for (auto& f : frames_)
        if (f.occupied && f.pid == pid) f = Frame{.number = f.number};
    processes_.erase(it);
    return true;
}

Process* MemoryManager::findProcess(int pid) {
    for (auto& p : processes_)
        if (p.pid == pid) return &p;
    return nullptr;
}

const Process* MemoryManager::findProcess(int pid) const {
    for (const auto& p : processes_)
        if (p.pid == pid) return &p;
    return nullptr;
}

Segment& MemoryManager::addSegment(int pid, const std::string& name, const std::string& type, int size) {
    Process* p = findProcess(pid);
    if (!p) throw std::invalid_argument("Process not found: PID " + std::to_string(pid));
    if (name.empty()) throw std::invalid_argument("Segment name must not be empty.");
    if (size <= 0) throw std::invalid_argument("Segment size must be positive.");
    int nextSegId = 0;
    for (const auto& s : p->segments) nextSegId = std::max(nextSegId, s.segId + 1);
    Segment seg;
    seg.segId = nextSegId;
    seg.name = name;
    seg.type = type.empty() ? "Data" : type;
    seg.size = size;
    buildPageTable(seg);
    for (auto& e : seg.pageTable) e.globalId = nextGlobalId_++;
    p->segments.push_back(std::move(seg));
    return p->segments.back();
}

bool MemoryManager::modifySegmentSize(int pid, int segId, int newSize) {
    if (newSize <= 0) throw std::invalid_argument("Segment size must be positive.");
    Process* p = findProcess(pid);
    if (!p) return false;
    Segment* seg = p->findSegment(segId);
    if (!seg) return false;
    // Free frames held by pages that are about to disappear or be rebuilt.
    for (const auto& e : seg->pageTable) {
        if (e.present) evictPage(e.globalId);
    }
    int oldCount = static_cast<int>(seg->pageTable.size());
    seg->size = newSize;
    resizePageTable(*seg);
    int newCount = static_cast<int>(seg->pageTable.size());
    // Preserve global ids of surviving pages; assign fresh ids to new pages.
    for (int i = 0; i < newCount; ++i) {
        if (i >= oldCount || seg->pageTable[i].globalId < 0) seg->pageTable[i].globalId = nextGlobalId_++;
        seg->pageTable[i].present = false;
        seg->pageTable[i].frame = -1;
    }
    return true;
}

bool MemoryManager::deleteSegment(int pid, int segId) {
    Process* p = findProcess(pid);
    if (!p) return false;
    auto it = std::find_if(p->segments.begin(), p->segments.end(),
                           [&](const Segment& s) { return s.segId == segId; });
    if (it == p->segments.end()) return false;
    for (const auto& e : it->pageTable)
        if (e.present) evictPage(e.globalId);
    p->segments.erase(it);
    return true;
}

AllocationResult MemoryManager::allocateAll() {
    deallocateAll();
    AllocationResult res;
    size_t frameIdx = 0;
    for (auto& p : processes_) {
        for (auto& seg : p.segments) {
            for (auto& e : seg.pageTable) {
                while (frameIdx < frames_.size() && frames_[frameIdx].occupied) ++frameIdx;
                if (frameIdx >= frames_.size()) {
                    ++res.unallocatedPages;
                    continue;
                }
                Frame& f = frames_[frameIdx];
                f.occupied = true;
                f.pid = p.pid;
                f.segId = seg.segId;
                f.page = e.page;
                f.globalId = e.globalId;
                f.loadOrder = ++loadCounter_;
                e.present = true;
                e.frame = f.number;
                ++res.allocatedPages;
            }
        }
    }
    if (res.unallocatedPages == 0)
        res.message = "All pages allocated to physical frames.";
    else
        res.message = "Physical memory full: " + std::to_string(res.unallocatedPages) +
                      " page(s) could not be allocated.";
    return res;
}

void MemoryManager::deallocateAll() {
    for (auto& f : frames_) {
        int n = f.number;
        f = Frame{};
        f.number = n;
    }
    for (auto& p : processes_)
        for (auto& seg : p.segments)
            for (auto& e : seg.pageTable) {
                e.present = false;
                e.frame = -1;
            }
}

int MemoryManager::allocatedFrames() const {
    int n = 0;
    for (const auto& f : frames_)
        if (f.occupied) ++n;
    return n;
}

int MemoryManager::totalSegments() const {
    int n = 0;
    for (const auto& p : processes_) n += static_cast<int>(p.segments.size());
    return n;
}

int MemoryManager::totalPages() const {
    int n = 0;
    for (const auto& p : processes_)
        for (const auto& s : p.segments) n += s.numPages();
    return n;
}

std::vector<int> MemoryManager::allGlobalPageIds() const {
    std::vector<int> ids;
    for (const auto& p : processes_)
        for (const auto& s : p.segments)
            for (const auto& e : s.pageTable) ids.push_back(e.globalId);
    std::sort(ids.begin(), ids.end());
    return ids;
}

Frame* MemoryManager::findFrameByGlobalId(int globalId) {
    for (auto& f : frames_)
        if (f.occupied && f.globalId == globalId) return &f;
    return nullptr;
}

PageTableEntry* MemoryManager::findEntry(int globalId) {
    for (auto& p : processes_)
        for (auto& seg : p.segments)
            for (auto& e : seg.pageTable)
                if (e.globalId == globalId) return &e;
    return nullptr;
}

void MemoryManager::evictPage(int globalId) {
    Frame* f = findFrameByGlobalId(globalId);
    if (f) {
        int n = f->number;
        *f = Frame{};
        f->number = n;
    }
    PageTableEntry* e = findEntry(globalId);
    if (e) {
        e->present = false;
        e->frame = -1;
    }
}

int MemoryManager::loadPageDemand(int pid, int segId, int page) {
    Process* p = findProcess(pid);
    if (!p) return -1;
    Segment* seg = p->findSegment(segId);
    if (!seg || page < 0 || page >= seg->numPages()) return -1;
    PageTableEntry& e = seg->pageTable[static_cast<size_t>(page)];
    if (e.present) return e.frame;

    int target = -1;
    for (auto& f : frames_)
        if (!f.occupied) { target = f.number; break; }
    if (target < 0) {
        // Evict earliest-loaded resident page (FIFO).
        long long best = -1;
        for (auto& f : frames_) {
            if (f.occupied && (best < 0 || f.loadOrder < best)) {
                best = f.loadOrder;
                target = f.number;
            }
        }
        if (target >= 0) evictPage(frames_[static_cast<size_t>(target)].globalId);
    }
    if (target < 0) return -1;
    Frame& f = frames_[static_cast<size_t>(target)];
    f.occupied = true;
    f.pid = pid;
    f.segId = segId;
    f.page = page;
    f.globalId = e.globalId;
    f.loadOrder = ++loadCounter_;
    e.present = true;
    e.frame = target;
    return target;
}

Json MemoryManager::stateToJson() const {
    Json j = Json::object();
    j.set("config", configToJson(config_));
    Json procs = Json::array();
    for (const auto& p : processes_) procs.push(processToJson(p));
    j.set("processes", procs);
    Json fr = Json::array();
    for (const auto& f : frames_) fr.push(frameToJson(f));
    j.set("frames", fr);
    j.set("allocatedFrames", allocatedFrames());
    j.set("freeFrames", config_.numFrames() - allocatedFrames());
    j.set("totalSegments", totalSegments());
    j.set("totalPages", totalPages());
    return j;
}
