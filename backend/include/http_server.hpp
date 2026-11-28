// HttpServer: small cross-platform (Winsock / POSIX sockets) HTTP server
// with path-pattern routing, JSON bodies and static file serving.
#pragma once

#include <functional>
#include <map>
#include <string>
#include <vector>

struct HttpRequest {
    std::string method;
    std::string path;                          // path without query string
    std::map<std::string, std::string> query;
    std::map<std::string, std::string> params; // {name} path parameters
    std::string body;
};

struct HttpResponse {
    int status = 200;
    std::string contentType = "application/json";
    std::string body;
};

class HttpServer {
public:
    using Handler = std::function<HttpResponse(const HttpRequest&)>;

    void route(const std::string& method, const std::string& pattern, Handler handler);
    void setStaticRoot(const std::string& dir) { staticRoot_ = dir; }
    // Blocking serve loop. Returns false when the socket cannot be set up.
    bool listen(int port);

private:
    struct Route {
        std::string method;
        std::vector<std::string> segments;
        Handler handler;
    };
    std::vector<Route> routes_;
    std::string staticRoot_;
    HttpResponse dispatch(const HttpRequest& req);
    HttpResponse serveStatic(const std::string& path);
};
