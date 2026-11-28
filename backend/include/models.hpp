// Core data model for the hybrid paging + segmentation simulator.
#pragma once

#include <string>
#include <vector>

#include "json.hpp"

// One page-table entry: a single page of a segment.
struct PageTableEntry {
    int page = 0;        // page number within its segment
    int globalId = -1;   // globally unique page id across all processes
    int frame = -1;      // physical frame holding the page, -1 when not present
    bool present = false;
};

// A logical segment of a process (Code / Data / Stack / Heap / custom).
struct Segment {
    int segId = 0;
    std::string name;
    std::string type;    // "Code" | "Data" | "Stack" | "Heap"
    int size = 0;        // size in bytes
    std::vector<PageTableEntry> pageTable;

    int numPages() const { return static_cast<int>(pageTable.size()); }
};

// Segment table entry point: a process owns an ordered list of segments.
struct Process {
    int pid = 0;
    std::string name;
    std::vector<Segment> segments;

    int totalSize() const {
        int s = 0;
        for (const auto& seg : segments) s += seg.size;
        return s;
    }
    const Segment* findSegment(int segId) const {
        for (const auto& seg : segments)
            if (seg.segId == segId) return &seg;
        return nullptr;
    }
    Segment* findSegment(int segId) {
        for (auto& seg : segments)
            if (seg.segId == segId) return &seg;
        return nullptr;
    }
};

// One physical memory frame.
struct Frame {
    int number = 0;
    bool occupied = false;
    int pid = -1;
    int segId = -1;
    int page = -1;
    int globalId = -1;
    long long loadOrder = 0;  // monotonically increasing load timestamp (FIFO eviction)
};

struct MemoryConfig {
    int pageSize = 1024;        // bytes per page / frame
    int totalMemory = 16384;    // bytes of physical memory
    int numFrames() const { return pageSize > 0 ? totalMemory / pageSize : 0; }
};

// ---- JSON serialization helpers -------------------------------------------

inline Json pageEntryToJson(const PageTableEntry& e) {
    Json j = Json::object();
    j.set("page", e.page);
    j.set("globalId", e.globalId);
    j.set("frame", e.frame);
    j.set("present", e.present);
    return j;
}

inline Json segmentToJson(const Segment& s) {
    Json j = Json::object();
    j.set("segId", s.segId);
    j.set("name", s.name);
    j.set("type", s.type);
    j.set("size", s.size);
    j.set("numPages", s.numPages());
    Json pt = Json::array();
    for (const auto& e : s.pageTable) pt.push(pageEntryToJson(e));
    j.set("pageTable", pt);
    return j;
}

inline Json processToJson(const Process& p) {
    Json j = Json::object();
    j.set("pid", p.pid);
    j.set("name", p.name);
    j.set("size", p.totalSize());
    Json segs = Json::array();
    for (const auto& s : p.segments) segs.push(segmentToJson(s));
    j.set("segments", segs);
    return j;
}

inline Json frameToJson(const Frame& f) {
    Json j = Json::object();
    j.set("frame", f.number);
    j.set("occupied", f.occupied);
    j.set("pid", f.pid);
    j.set("segId", f.segId);
    j.set("page", f.page);
    j.set("globalId", f.globalId);
    return j;
}

inline Json configToJson(const MemoryConfig& c) {
    Json j = Json::object();
    j.set("pageSize", c.pageSize);
    j.set("totalMemory", c.totalMemory);
    j.set("numFrames", c.numFrames());
    return j;
}
