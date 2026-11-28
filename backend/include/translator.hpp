// AddressTranslator: step-by-step segmented-paging address translation
// (Module 2). A logical address is (process, segment, offset); the offset is
// split into page number + displacement using the configured page size, the
// page table yields a frame, and the physical address is frame*pageSize+disp.
#pragma once

#include <string>
#include <vector>

#include "json.hpp"
#include "memory_manager.hpp"

struct TranslationStep {
    int step = 0;
    std::string title;
    std::string detail;
    std::string value;
};

struct TranslationResult {
    int pid = -1;
    int segId = -1;
    int offset = 0;
    int pageSize = 0;
    std::string status;  // ok | page_fault_loaded | invalid_process |
                         // invalid_segment | segment_limit_exceeded
    int page = -1;
    int displacement = -1;
    int frame = -1;
    bool hasPhysical = false;
    int physicalAddress = 0;
    std::string message;
    std::vector<TranslationStep> steps;

    Json toJson() const;
};

class AddressTranslator {
public:
    explicit AddressTranslator(MemoryManager& mm) : mm_(mm) {}
    TranslationResult translate(int pid, int segId, int offset);

private:
    MemoryManager& mm_;
};
