#include "simulation.hpp"

#include <algorithm>
#include <stdexcept>

Json SimulationStep::toJson() const {
    Json j = Json::object();
    j.set("index", index);
    j.set("page", page);
    j.set("hit", hit);
    j.set("fault", fault);
    Json fr = Json::array();
    for (int f : frames) fr.push(f);
    j.set("frames", fr);
    j.set("evicted", evicted);
    j.set("activeAlgorithm", activeAlgorithm);
    if (decision.empty()) j.set("decision", Json());
    else j.set("decision", decision);
    return j;
}

Json PerformanceSummary::toJson() const {
    Json j = Json::object();
    j.set("accesses", accesses);
    j.set("hits", hits);
    j.set("faults", faults);
    j.set("replacements", replacements);
    j.set("hitRatio", hitRatio());
    j.set("faultRatio", faultRatio());
    return j;
}

Json SimulationResult::toJson() const {
    Json j = Json::object();
    j.set("algorithm", algorithm);
    j.set("finalAlgorithm", finalAlgorithm);
    Json stepsJson = Json::array();
    for (const auto& s : steps) stepsJson.push(s.toJson());
    j.set("steps", stepsJson);
    j.set("summary", summary.toJson());
    Json dec = Json::array();
    for (const auto& d : decisions) dec.push(d.toJson());
    j.set("decisions", dec);
    return j;
}

std::unique_ptr<PageReplacementAlgorithm> SimulationEngine::makeStrategy(const std::string& algorithm,
                                                                         int windowSize, double reuseThreshold,
                                                                         double sequentialThreshold) {
    if (algorithm == "FIFO") return std::make_unique<FIFOReplacement>();
    if (algorithm == "LRU") return std::make_unique<LRUReplacement>();
    if (algorithm == "ADAPTIVE")
        return std::make_unique<AdaptiveReplacementController>(windowSize, reuseThreshold, sequentialThreshold);
    throw std::invalid_argument("Unknown algorithm: " + algorithm + " (expected FIFO, LRU or ADAPTIVE)");
}

SimulationResult SimulationEngine::run(const std::string& algorithm, const std::vector<int>& references,
                                       int numFrames, int windowSize, double reuseThreshold,
                                       double sequentialThreshold) {
    if (numFrames < 1) throw std::invalid_argument("Number of frames must be at least 1.");
    if (references.empty()) throw std::invalid_argument("Reference sequence must not be empty.");
    auto strategy = makeStrategy(algorithm, windowSize, reuseThreshold, sequentialThreshold);

    SimulationResult result;
    result.algorithm = algorithm;
    std::vector<int> frames(static_cast<size_t>(numFrames), -1);

    size_t decisionCursor = 0;
    for (size_t i = 0; i < references.size(); ++i) {
        int page = references[i];
        SimulationStep step;
        step.index = static_cast<int>(i);
        step.page = page;
        step.activeAlgorithm = strategy->activeName();

        auto it = std::find(frames.begin(), frames.end(), page);
        if (it != frames.end()) {
            step.hit = true;
            strategy->onAccess(page, false);
            ++result.summary.hits;
        } else {
            step.fault = true;
            ++result.summary.faults;
            auto freeIt = std::find(frames.begin(), frames.end(), -1);
            if (freeIt != frames.end()) {
                *freeIt = page;
                strategy->onAccess(page, true);
            } else {
                int victim = strategy->victimIndex(frames);
                step.evicted = frames[static_cast<size_t>(victim)];
                strategy->onEvict(step.evicted);
                frames[static_cast<size_t>(victim)] = page;
                strategy->onAccess(page, true);
                ++result.summary.replacements;
            }
        }
        strategy->observe(page, step.fault);
        // Attach any adaptive decision that was made at this reference.
        const auto& decs = strategy->decisions();
        if (decisionCursor < decs.size() && decs[decisionCursor].atIndex == static_cast<int>(i) + 1) {
            step.decision = decs[decisionCursor].reason;
            ++decisionCursor;
        }
        step.frames = frames;
        result.steps.push_back(step);
        ++result.summary.accesses;
    }
    result.finalAlgorithm = strategy->activeName();
    result.decisions = strategy->decisions();
    return result;
}
