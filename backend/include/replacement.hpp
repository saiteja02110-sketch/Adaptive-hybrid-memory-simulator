// Page replacement strategies (Module 3): FIFO, LRU and an adaptive
// controller that deterministically switches between FIFO and LRU based on
// observed workload metrics over a configurable observation window.
#pragma once

#include <deque>
#include <string>
#include <unordered_map>
#include <vector>

#include "json.hpp"

// A decision made by the adaptive controller at a window boundary.
struct AdaptiveDecision {
    int atIndex = 0;             // reference index at which the decision applies
    std::string from;
    std::string to;
    std::string reason;
    double reuseRatio = 0.0;       // fraction of window refs that repeat a page seen earlier in the window
    double sequentialRatio = 0.0;  // fraction of adjacent pairs (a,b) with b == a+1
    double distinctRatio = 0.0;    // distinct pages / window length
    double faultRate = 0.0;        // faults / window length

    Json toJson() const;
};

// Abstract replacement strategy. The simulation engine owns the frame array;
// a strategy only tracks metadata and picks a victim frame index.
class PageReplacementAlgorithm {
public:
    virtual ~PageReplacementAlgorithm() = default;
    virtual std::string name() const = 0;
    virtual void onAccess(int page, bool isLoad) = 0;   // every reference
    virtual void onEvict(int page) = 0;                 // a page leaves memory
    virtual int victimIndex(const std::vector<int>& frames) const = 0;
    virtual void observe(int /*page*/, bool /*fault*/) {}  // adaptive hook
    virtual std::string activeName() const { return name(); }
    virtual const std::vector<AdaptiveDecision>& decisions() const {
        static const std::vector<AdaptiveDecision> empty;
        return empty;
    }
};

class FIFOReplacement : public PageReplacementAlgorithm {
public:
    std::string name() const override { return "FIFO"; }
    void onAccess(int page, bool isLoad) override;
    void onEvict(int page) override;
    int victimIndex(const std::vector<int>& frames) const override;

private:
    std::deque<int> order_;  // load order, front = oldest
};

class LRUReplacement : public PageReplacementAlgorithm {
public:
    std::string name() const override { return "LRU"; }
    void onAccess(int page, bool isLoad) override;
    void onEvict(int page) override;
    int victimIndex(const std::vector<int>& frames) const override;

private:
    std::unordered_map<int, long long> lastUsed_;
    long long tick_ = 0;
};

// Adaptive controller: runs FIFO and LRU trackers in parallel on every
// access; the active one selects victims. At each observation-window
// boundary it evaluates deterministic metrics and may switch:
//   reuseRatio >= reuseThreshold        -> LRU  (strong temporal locality)
//   sequentialRatio >= seqThreshold     -> FIFO (sequential streaming)
//   otherwise                           -> keep current strategy (mixed)
// Every evaluation is recorded as an AdaptiveDecision with its reason,
// including evaluations that keep the current strategy.
class AdaptiveReplacementController : public PageReplacementAlgorithm {
public:
    AdaptiveReplacementController(int windowSize = 20, double reuseThreshold = 0.40,
                                  double sequentialThreshold = 0.50);

    std::string name() const override { return "ADAPTIVE"; }
    std::string activeName() const override { return active_; }
    void onAccess(int page, bool isLoad) override;
    void onEvict(int page) override;
    int victimIndex(const std::vector<int>& frames) const override;
    void observe(int page, bool fault) override;
    const std::vector<AdaptiveDecision>& decisions() const override { return decisions_; }

    int windowSize() const { return windowSize_; }
    double reuseThreshold() const { return reuseThreshold_; }
    double sequentialThreshold() const { return sequentialThreshold_; }

private:
    void evaluateWindow();

    FIFOReplacement fifo_;
    LRUReplacement lru_;
    std::string active_ = "FIFO";
    int windowSize_;
    double reuseThreshold_;
    double sequentialThreshold_;
    std::vector<int> windowRefs_;
    int windowFaults_ = 0;
    int totalObserved_ = 0;
    std::vector<AdaptiveDecision> decisions_;
};
