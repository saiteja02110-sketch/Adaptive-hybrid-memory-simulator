#include "replacement.hpp"

#include <algorithm>
#include <unordered_set>

Json AdaptiveDecision::toJson() const {
    Json j = Json::object();
    j.set("atIndex", atIndex);
    j.set("from", from);
    j.set("to", to);
    j.set("reason", reason);
    j.set("reuseRatio", reuseRatio);
    j.set("sequentialRatio", sequentialRatio);
    j.set("distinctRatio", distinctRatio);
    j.set("faultRate", faultRate);
    return j;
}

// ---- FIFO ------------------------------------------------------------------

void FIFOReplacement::onAccess(int page, bool isLoad) {
    if (isLoad) order_.push_back(page);
}

void FIFOReplacement::onEvict(int page) {
    order_.erase(std::remove(order_.begin(), order_.end(), page), order_.end());
}

int FIFOReplacement::victimIndex(const std::vector<int>& frames) const {
    for (int pg : order_) {
        for (size_t i = 0; i < frames.size(); ++i)
            if (frames[i] == pg) return static_cast<int>(i);
    }
    return 0;
}

// ---- LRU -------------------------------------------------------------------

void LRUReplacement::onAccess(int page, bool /*isLoad*/) { lastUsed_[page] = ++tick_; }

void LRUReplacement::onEvict(int page) { lastUsed_.erase(page); }

int LRUReplacement::victimIndex(const std::vector<int>& frames) const {
    int best = 0;
    long long bestTime = -1;
    for (size_t i = 0; i < frames.size(); ++i) {
        auto it = lastUsed_.find(frames[i]);
        long long t = (it == lastUsed_.end()) ? 0 : it->second;
        if (bestTime < 0 || t < bestTime) {
            bestTime = t;
            best = static_cast<int>(i);
        }
    }
    return best;
}

// ---- Adaptive controller ----------------------------------------------------

AdaptiveReplacementController::AdaptiveReplacementController(int windowSize, double reuseThreshold,
                                                             double sequentialThreshold)
    : windowSize_(windowSize < 4 ? 4 : windowSize),
      reuseThreshold_(reuseThreshold),
      sequentialThreshold_(sequentialThreshold) {}

void AdaptiveReplacementController::onAccess(int page, bool isLoad) {
    fifo_.onAccess(page, isLoad);
    lru_.onAccess(page, isLoad);
}

void AdaptiveReplacementController::onEvict(int page) {
    fifo_.onEvict(page);
    lru_.onEvict(page);
}

int AdaptiveReplacementController::victimIndex(const std::vector<int>& frames) const {
    return active_ == "LRU" ? lru_.victimIndex(frames) : fifo_.victimIndex(frames);
}

void AdaptiveReplacementController::observe(int page, bool fault) {
    windowRefs_.push_back(page);
    if (fault) ++windowFaults_;
    ++totalObserved_;
    if (static_cast<int>(windowRefs_.size()) >= windowSize_) evaluateWindow();
}

void AdaptiveReplacementController::evaluateWindow() {
    const int n = static_cast<int>(windowRefs_.size());
    AdaptiveDecision d;
    d.atIndex = totalObserved_;  // decision applies from the next reference
    d.from = active_;

    std::unordered_set<int> seen;
    int repeats = 0;
    for (int pg : windowRefs_) {
        if (seen.count(pg)) ++repeats;
        seen.insert(pg);
    }
    d.reuseRatio = n > 0 ? static_cast<double>(repeats) / n : 0.0;
    d.distinctRatio = n > 0 ? static_cast<double>(seen.size()) / n : 0.0;
    int seq = 0;
    for (int i = 1; i < n; ++i)
        if (windowRefs_[static_cast<size_t>(i)] == windowRefs_[static_cast<size_t>(i - 1)] + 1) ++seq;
    d.sequentialRatio = n > 1 ? static_cast<double>(seq) / (n - 1) : 0.0;
    d.faultRate = n > 0 ? static_cast<double>(windowFaults_) / n : 0.0;

    if (d.reuseRatio >= reuseThreshold_) {
        d.to = "LRU";
        d.reason = "Reuse ratio " + std::to_string(d.reuseRatio) +
                   " >= threshold " + std::to_string(reuseThreshold_) +
                   ": strong temporal locality and repeated page reuse, so LRU keeps hot pages resident.";
    } else if (d.sequentialRatio >= sequentialThreshold_) {
        d.to = "FIFO";
        d.reason = "Sequential ratio " + std::to_string(d.sequentialRatio) + " >= threshold " +
                   std::to_string(sequentialThreshold_) +
                   ": sequential streaming with low reuse, so FIFO avoids recency bookkeeping with equal results.";
    } else {
        d.to = active_;
        d.reason = "Mixed pattern (reuse " + std::to_string(d.reuseRatio) + ", sequential " +
                   std::to_string(d.sequentialRatio) +
                   "): neither threshold met, keeping the current strategy.";
    }
    active_ = d.to;
    decisions_.push_back(d);
    windowRefs_.clear();
    windowFaults_ = 0;
}
