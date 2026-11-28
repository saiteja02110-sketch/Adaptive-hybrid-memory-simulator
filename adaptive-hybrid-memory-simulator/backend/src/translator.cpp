#include "translator.hpp"

Json TranslationResult::toJson() const {
    Json j = Json::object();
    j.set("pid", pid);
    j.set("segId", segId);
    j.set("offset", offset);
    j.set("pageSize", pageSize);
    j.set("status", status);
    j.set("page", page);
    j.set("displacement", displacement);
    j.set("frame", frame);
    if (hasPhysical) j.set("physicalAddress", physicalAddress);
    else j.set("physicalAddress", Json());
    j.set("message", message);
    Json stepsJson = Json::array();
    for (const auto& s : steps) {
        Json sj = Json::object();
        sj.set("step", s.step);
        sj.set("title", s.title);
        sj.set("detail", s.detail);
        sj.set("value", s.value);
        stepsJson.push(sj);
    }
    j.set("steps", stepsJson);
    return j;
}

TranslationResult AddressTranslator::translate(int pid, int segId, int offset) {
    TranslationResult r;
    r.pid = pid;
    r.segId = segId;
    r.offset = offset;
    r.pageSize = mm_.config().pageSize;
    int n = 0;
    auto addStep = [&](const std::string& title, const std::string& detail, const std::string& value) {
        r.steps.push_back(TranslationStep{++n, title, detail, value});
    };

    addStep("Logical address received",
            "Logical address = (PID " + std::to_string(pid) + ", Segment " + std::to_string(segId) +
                ", Offset " + std::to_string(offset) + ")",
            std::to_string(offset));

    const Process* p = mm_.findProcess(pid);
    if (!p) {
        r.status = "invalid_process";
        r.message = "Translation failed: no process with PID " + std::to_string(pid) + ".";
        addStep("Process lookup", "Segment table for PID " + std::to_string(pid) + " not found.", "ERROR");
        return r;
    }
    addStep("Segment table lookup",
            "Process '" + p->name + "' has " + std::to_string(p->segments.size()) + " segment(s).",
            "PID " + std::to_string(pid));

    const Segment* seg = p->findSegment(segId);
    if (!seg) {
        r.status = "invalid_segment";
        r.message = "Segmentation fault: segment " + std::to_string(segId) + " does not exist in process '" +
                    p->name + "'.";
        addStep("Segment validation",
                "Segment number " + std::to_string(segId) + " is not present in the segment table.",
                "INVALID SEGMENT");
        return r;
    }
    addStep("Segment validation",
            "Segment '" + seg->name + "' (" + seg->type + ") found. Limit = " + std::to_string(seg->size) +
                " bytes.",
            "Limit " + std::to_string(seg->size));

    if (offset < 0 || offset >= seg->size) {
        r.status = "segment_limit_exceeded";
        r.message = "Segmentation fault: offset " + std::to_string(offset) + " exceeds segment limit " +
                    std::to_string(seg->size) + " bytes.";
        addStep("Limit check",
                "Offset " + std::to_string(offset) + " >= segment limit " + std::to_string(seg->size) + ".",
                "LIMIT VIOLATION");
        return r;
    }
    addStep("Limit check",
            "Offset " + std::to_string(offset) + " < limit " + std::to_string(seg->size) + ". Access allowed.",
            "OK");

    int page = offset / r.pageSize;
    int disp = offset % r.pageSize;
    r.page = page;
    r.displacement = disp;
    addStep("Split offset into page + displacement",
            "Page = Offset / PageSize = " + std::to_string(offset) + " / " + std::to_string(r.pageSize) +
                " = " + std::to_string(page) + "; Displacement = Offset % PageSize = " + std::to_string(disp) +
                ".",
            "Page " + std::to_string(page) + ", Disp " + std::to_string(disp));

    const PageTableEntry& entry = seg->pageTable[static_cast<size_t>(page)];
    if (entry.present) {
        r.frame = entry.frame;
        addStep("Page table lookup",
                "Page " + std::to_string(page) + " is present in frame " + std::to_string(entry.frame) + ".",
                "Frame " + std::to_string(entry.frame));
        r.status = "ok";
        r.message = "Address translated successfully (page already resident).";
    } else {
        addStep("Page table lookup",
                "Page " + std::to_string(page) + " is NOT present in physical memory.",
                "PAGE FAULT");
        int frame = mm_.loadPageDemand(pid, segId, page);
        if (frame < 0) {
            r.status = "segment_limit_exceeded";
            r.message = "Page fault could not be serviced: no frame available.";
            return r;
        }
        r.frame = frame;
        addStep("Page fault service (demand paging)",
                "Page " + std::to_string(page) + " loaded into frame " + std::to_string(frame) +
                    " (evicting the earliest-loaded page if memory was full).",
                "Frame " + std::to_string(frame));
        r.status = "page_fault_loaded";
        r.message = "Page fault occurred; the page was loaded on demand and translation completed.";
    }

    r.physicalAddress = r.frame * r.pageSize + disp;
    r.hasPhysical = true;
    addStep("Physical address computation",
            "Physical Address = Frame x PageSize + Displacement = " + std::to_string(r.frame) + " x " +
                std::to_string(r.pageSize) + " + " + std::to_string(disp) + " = " +
                std::to_string(r.physicalAddress) + ".",
            std::to_string(r.physicalAddress));
    return r;
}
