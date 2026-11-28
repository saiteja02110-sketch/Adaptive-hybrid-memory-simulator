// WorkloadGenerator: deterministic (seeded) page-reference workloads over
// the pages that exist in the current configuration.
#pragma once

#include <string>
#include <vector>

class WorkloadGenerator {
public:
    // type: sequential | random | repeated | locality | mixed
    // pages: sorted list of valid global page ids (must be non-empty).
    static std::vector<int> generate(const std::string& type, const std::vector<int>& pages, int length,
                                     unsigned int seed);
    static std::string describe(const std::string& type);
};
