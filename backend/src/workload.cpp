#include "workload.hpp"

#include <algorithm>
#include <random>
#include <stdexcept>

std::vector<int> WorkloadGenerator::generate(const std::string& type, const std::vector<int>& pages, int length,
                                             unsigned int seed) {
    if (pages.empty()) throw std::invalid_argument("No pages exist yet: create at least one process first.");
    if (length < 1) throw std::invalid_argument("Workload length must be at least 1.");
    if (length > 10000) throw std::invalid_argument("Workload length too large (max 10000).");
    std::mt19937 rng(seed);
    std::vector<int> refs;
    refs.reserve(static_cast<size_t>(length));
    const int n = static_cast<int>(pages.size());
    auto pageAt = [&](int idx) { return pages[static_cast<size_t>(((idx % n) + n) % n)]; };

    if (type == "sequential") {
        for (int i = 0; i < length; ++i) refs.push_back(pageAt(i));
    } else if (type == "random") {
        std::uniform_int_distribution<int> dist(0, n - 1);
        for (int i = 0; i < length; ++i) refs.push_back(pages[static_cast<size_t>(dist(rng))]);
    } else if (type == "repeated") {
        // A small hot subset (about 20% of pages, at least 1) takes ~80% of refs.
        int hot = std::max(1, n / 5);
        std::uniform_int_distribution<int> hotDist(0, hot - 1);
        std::uniform_int_distribution<int> allDist(0, n - 1);
        std::uniform_real_distribution<double> coin(0.0, 1.0);
        for (int i = 0; i < length; ++i) {
            if (coin(rng) < 0.8) refs.push_back(pages[static_cast<size_t>(hotDist(rng))]);
            else refs.push_back(pages[static_cast<size_t>(allDist(rng))]);
        }
    } else if (type == "locality") {
        // A working-set window of up to 4 pages drifts slowly across the page space.
        std::uniform_int_distribution<int> inWin(0, std::min(4, n) - 1);
        std::uniform_real_distribution<double> coin(0.0, 1.0);
        int base = 0;
        for (int i = 0; i < length; ++i) {
            refs.push_back(pageAt(base + inWin(rng)));
            if (coin(rng) < 0.15) base = (base + 1) % n;  // drift the working set
        }
    } else if (type == "mixed") {
        // Four phases: sequential, random, repeated, locality.
        int phase = length / 4;
        auto append = [&](const std::string& t, int len, unsigned s) {
            if (len <= 0) return;
            auto sub = generate(t, pages, len, s);
            refs.insert(refs.end(), sub.begin(), sub.end());
        };
        append("sequential", phase, seed);
        append("random", phase, seed + 1);
        append("repeated", phase, seed + 2);
        append("locality", length - 3 * phase, seed + 3);
    } else {
        throw std::invalid_argument("Unknown workload type: " + type);
    }
    return refs;
}

std::string WorkloadGenerator::describe(const std::string& type) {
    if (type == "sequential") return "Pages referenced in increasing order, wrapping around.";
    if (type == "random") return "Uniformly random page references (seeded, reproducible).";
    if (type == "repeated") return "A small hot subset of pages receives about 80% of references.";
    if (type == "locality") return "References cluster in a small working set that drifts slowly.";
    if (type == "mixed") return "Sequential, random, repeated and locality phases concatenated.";
    return "";
}
