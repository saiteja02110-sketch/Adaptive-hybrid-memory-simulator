// SimulationEngine + PerformanceAnalyzer (Module 3): runs a page-reference
// sequence against a standalone frame set using a chosen replacement
// strategy and records every step plus exact summary metrics.
#pragma once

#include <memory>
#include <string>
#include <vector>

#include "json.hpp"
#include "replacement.hpp"

struct SimulationStep {
    int index = 0;
    int page = -1;
    bool hit = false;
    bool fault = false;
    std::vector<int> frames;  // global page ids per frame after the access, -1 = empty
    int evicted = -1;         // evicted page id, -1 when none
    std::string activeAlgorithm;
    std::string decision;     // adaptive decision note at this index, "" when none

    Json toJson() const;
};

struct PerformanceSummary {
    int accesses = 0;
    int hits = 0;
    int faults = 0;
    int replacements = 0;
    double hitRatio() const { return accesses ? static_cast<double>(hits) / accesses : 0.0; }
    double faultRatio() const { return accesses ? static_cast<double>(faults) / accesses : 0.0; }

    Json toJson() const;
};

struct SimulationResult {
    std::string algorithm;
    std::string finalAlgorithm;
    std::vector<SimulationStep> steps;
    PerformanceSummary summary;
    std::vector<AdaptiveDecision> decisions;

    Json toJson() const;
};

class SimulationEngine {
public:
    // algorithm: "FIFO" | "LRU" | "ADAPTIVE". Deterministic for a given input.
    static SimulationResult run(const std::string& algorithm, const std::vector<int>& references,
                                int numFrames, int windowSize = 20, double reuseThreshold = 0.40,
                                double sequentialThreshold = 0.50);
    static std::unique_ptr<PageReplacementAlgorithm> makeStrategy(const std::string& algorithm, int windowSize,
                                                                  double reuseThreshold,
                                                                  double sequentialThreshold);
};
