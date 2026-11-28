#include "http_server.hpp"

#include <algorithm>
#include <cctype>
#include <cstdio>
#include <cstring>
#include <fstream>
#include <sstream>
#include <thread>

#ifdef _WIN32
#include <winsock2.h>
#include <ws2tcpip.h>
#pragma comment(lib, "ws2_32.lib")
using SocketHandle = SOCKET;
static const SocketHandle kInvalid = INVALID_SOCKET;
static void closeSocket(SocketHandle s) { closesocket(s); }
#else
#include <arpa/inet.h>
#include <netinet/in.h>
#include <sys/socket.h>
#include <unistd.h>
using SocketHandle = int;
static const SocketHandle kInvalid = -1;
static void closeSocket(SocketHandle s) { close(s); }
#endif

static std::vector<std::string> splitPath(const std::string& path) {
    std::vector<std::string> parts;
    std::string cur;
    for (char c : path) {
        if (c == '/') {
            if (!cur.empty()) parts.push_back(cur);
            cur.clear();
        } else {
            cur += c;
        }
    }
    if (!cur.empty()) parts.push_back(cur);
    return parts;
}

static std::string urlDecode(const std::string& s) {
    std::string out;
    for (size_t i = 0; i < s.size(); ++i) {
        if (s[i] == '%' && i + 2 < s.size()) {
            auto hex = [](char c) -> int {
                if (c >= '0' && c <= '9') return c - '0';
                if (c >= 'a' && c <= 'f') return c - 'a' + 10;
                if (c >= 'A' && c <= 'F') return c - 'A' + 10;
                return 0;
            };
            out += static_cast<char>(hex(s[i + 1]) * 16 + hex(s[i + 2]));
            i += 2;
        } else if (s[i] == '+') {
            out += ' ';
        } else {
            out += s[i];
        }
    }
    return out;
}

void HttpServer::route(const std::string& method, const std::string& pattern, Handler handler) {
    routes_.push_back(Route{method, splitPath(pattern), std::move(handler)});
}

HttpResponse HttpServer::dispatch(const HttpRequest& req) {
    auto pathSegs = splitPath(req.path);
    for (const auto& r : routes_) {
        if (r.method != req.method || r.segments.size() != pathSegs.size()) continue;
        HttpRequest m = req;
        bool ok = true;
        for (size_t i = 0; i < r.segments.size(); ++i) {
            const std::string& pat = r.segments[i];
            if (pat.size() > 2 && pat.front() == '{' && pat.back() == '}') {
                m.params[pat.substr(1, pat.size() - 2)] = urlDecode(pathSegs[i]);
            } else if (pat != pathSegs[i]) {
                ok = false;
                break;
            }
        }
        if (ok) return r.handler(m);
    }
    if (req.method == "GET" && !staticRoot_.empty()) return serveStatic(req.path);
    HttpResponse res;
    res.status = 404;
    res.body = "{\"error\":\"Not found: " + req.method + " " + req.path + "\"}";
    return res;
}

static std::string contentTypeFor(const std::string& path) {
    auto ends = [&](const char* ext) {
        size_t n = std::strlen(ext);
        return path.size() >= n && path.compare(path.size() - n, n, ext) == 0;
    };
    if (ends(".html")) return "text/html";
    if (ends(".js")) return "application/javascript";
    if (ends(".css")) return "text/css";
    if (ends(".json")) return "application/json";
    if (ends(".svg")) return "image/svg+xml";
    if (ends(".png")) return "image/png";
    if (ends(".ico")) return "image/x-icon";
    return "application/octet-stream";
}

HttpResponse HttpServer::serveStatic(const std::string& path) {
    std::string rel = (path == "/" || path.empty()) ? "/index.html" : path;
    if (rel.find("..") != std::string::npos) {
        HttpResponse res;
        res.status = 400;
        res.body = "{\"error\":\"Bad path\"}";
        return res;
    }
    std::ifstream in(staticRoot_ + rel, std::ios::binary);
    if (!in) {
        // SPA fallback: unknown non-file routes get index.html.
        std::ifstream idx(staticRoot_ + "/index.html", std::ios::binary);
        if (!idx) {
            HttpResponse res;
            res.status = 404;
            res.body = "{\"error\":\"Frontend not built yet. Run the frontend dev server or build it.\"}";
            return res;
        }
        std::stringstream ss;
        ss << idx.rdbuf();
        HttpResponse res;
        res.contentType = "text/html";
        res.body = ss.str();
        return res;
    }
    std::stringstream ss;
    ss << in.rdbuf();
    HttpResponse res;
    res.contentType = contentTypeFor(rel);
    res.body = ss.str();
    return res;
}

static bool sendAll(SocketHandle s, const std::string& data) {
    size_t sent = 0;
    while (sent < data.size()) {
        int n = send(s, data.data() + sent, static_cast<int>(data.size() - sent), 0);
        if (n <= 0) return false;
        sent += static_cast<size_t>(n);
    }
    return true;
}

static std::string statusText(int status) {
    switch (status) {
        case 200: return "OK";
        case 201: return "Created";
        case 400: return "Bad Request";
        case 404: return "Not Found";
        case 500: return "Internal Server Error";
        default: return "OK";
    }
}

bool HttpServer::listen(int port) {
#ifdef _WIN32
    WSADATA wsa;
    if (WSAStartup(MAKEWORD(2, 2), &wsa) != 0) return false;
#endif
    SocketHandle server = socket(AF_INET, SOCK_STREAM, 0);
    if (server == kInvalid) return false;
    int opt = 1;
    setsockopt(server, SOL_SOCKET, SO_REUSEADDR, reinterpret_cast<const char*>(&opt), sizeof(opt));
    sockaddr_in addr{};
    addr.sin_family = AF_INET;
    addr.sin_addr.s_addr = INADDR_ANY;
    addr.sin_port = htons(static_cast<unsigned short>(port));
    if (bind(server, reinterpret_cast<sockaddr*>(&addr), sizeof(addr)) != 0) {
        closeSocket(server);
        return false;
    }
    if (::listen(server, 64) != 0) {
        closeSocket(server);
        return false;
    }
    std::printf("Backend listening on http://localhost:%d\n", port);
    std::fflush(stdout);

    while (true) {
        SocketHandle client = accept(server, nullptr, nullptr);
        if (client == kInvalid) continue;
        std::thread([this, client]() {
            std::string raw;
            char buf[8192];
            size_t headerEnd = std::string::npos;
            long contentLength = 0;
            while (true) {
                int n = recv(client, buf, sizeof(buf), 0);
                if (n <= 0) break;
                raw.append(buf, static_cast<size_t>(n));
                if (headerEnd == std::string::npos) {
                    headerEnd = raw.find("\r\n\r\n");
                    if (headerEnd != std::string::npos) {
                        std::string head = raw.substr(0, headerEnd);
                        std::string low = head;
                        std::transform(low.begin(), low.end(), low.begin(),
                                       [](unsigned char c) { return std::tolower(c); });
                        size_t cl = low.find("content-length:");
                        if (cl != std::string::npos) contentLength = std::atol(low.c_str() + cl + 15);
                    }
                }
                if (headerEnd != std::string::npos &&
                    raw.size() >= headerEnd + 4 + static_cast<size_t>(contentLength))
                    break;
                if (raw.size() > (1u << 22)) break;  // 4 MB cap
            }
            HttpResponse res;
            try {
                // Parse request line.
                std::istringstream headStream(raw.substr(0, raw.find("\r\n")));
                HttpRequest req;
                std::string version;
                headStream >> req.method >> req.path >> version;
                size_t q = req.path.find('?');
                if (q != std::string::npos) {
                    std::string qs = req.path.substr(q + 1);
                    req.path = req.path.substr(0, q);
                    size_t start = 0;
                    while (start < qs.size()) {
                        size_t eq = qs.find('=', start);
                        size_t amp = qs.find('&', start);
                        if (eq == std::string::npos) break;
                        std::string k = qs.substr(start, eq - start);
                        std::string v = qs.substr(eq + 1, (amp == std::string::npos ? qs.size() : amp) - eq - 1);
                        req.query[urlDecode(k)] = urlDecode(v);
                        if (amp == std::string::npos) break;
                        start = amp + 1;
                    }
                }
                size_t bodyStart = raw.find("\r\n\r\n");
                if (bodyStart != std::string::npos) req.body = raw.substr(bodyStart + 4);
                if (req.method == "OPTIONS") {
                    res.status = 200;
                    res.contentType = "text/plain";
                    res.body = "";
                } else {
                    res = dispatch(req);
                }
            } catch (const std::exception& e) {
                res.status = 500;
                res.body = std::string("{\"error\":\"") + e.what() + "\"}";
            }
            std::ostringstream out;
            out << "HTTP/1.1 " << res.status << " " << statusText(res.status) << "\r\n";
            out << "Content-Type: " << res.contentType << "\r\n";
            out << "Content-Length: " << res.body.size() << "\r\n";
            out << "Access-Control-Allow-Origin: *\r\n";
            out << "Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS\r\n";
            out << "Access-Control-Allow-Headers: Content-Type\r\n";
            out << "Connection: close\r\n\r\n";
            out << res.body;
            sendAll(client, out.str());
            closeSocket(client);
        }).detach();
    }
    return true;
}
