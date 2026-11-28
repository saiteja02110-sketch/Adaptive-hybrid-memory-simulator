// Minimal dependency-free JSON value, parser and serializer (C++20).
// Sufficient for the simulator's REST API payloads.
#pragma once

#include <cstdint>
#include <map>
#include <memory>
#include <stdexcept>
#include <string>
#include <utility>
#include <vector>

class Json {
public:
    enum class Type { Null, Bool, Number, String, Array, Object };

    Json() : type_(Type::Null) {}
    Json(bool v) : type_(Type::Bool), bool_(v) {}
    Json(int v) : type_(Type::Number), number_(v) {}
    Json(long long v) : type_(Type::Number), number_(static_cast<double>(v)) {}
    Json(double v) : type_(Type::Number), number_(v) {}
    Json(const char* v) : type_(Type::String), string_(v) {}
    Json(const std::string& v) : type_(Type::String), string_(v) {}

    static Json array() { Json j; j.type_ = Type::Array; return j; }
    static Json object() { Json j; j.type_ = Type::Object; return j; }

    Type type() const { return type_; }
    bool isNull() const { return type_ == Type::Null; }
    bool isBool() const { return type_ == Type::Bool; }
    bool isNumber() const { return type_ == Type::Number; }
    bool isString() const { return type_ == Type::String; }
    bool isArray() const { return type_ == Type::Array; }
    bool isObject() const { return type_ == Type::Object; }

    bool asBool() const { return bool_; }
    double asNumber() const { return number_; }
    long long asInt() const { return static_cast<long long>(number_); }
    const std::string& asString() const { return string_; }
    const std::vector<Json>& asArray() const { return array_; }
    const std::map<std::string, Json>& asObject() const { return object_; }

    bool has(const std::string& key) const {
        return type_ == Type::Object && object_.find(key) != object_.end();
    }
    const Json& at(const std::string& key) const {
        static const Json nullJson;
        if (type_ != Type::Object) return nullJson;
        auto it = object_.find(key);
        return it == object_.end() ? nullJson : it->second;
    }
    // Convenience getters with defaults, used by route handlers.
    long long getInt(const std::string& key, long long def) const {
        const Json& v = at(key);
        return v.isNumber() ? v.asInt() : def;
    }
    double getDouble(const std::string& key, double def) const {
        const Json& v = at(key);
        return v.isNumber() ? v.asNumber() : def;
    }
    std::string getString(const std::string& key, const std::string& def) const {
        const Json& v = at(key);
        return v.isString() ? v.asString() : def;
    }
    bool getBool(const std::string& key, bool def) const {
        const Json& v = at(key);
        return v.isBool() ? v.asBool() : def;
    }

    void push(const Json& v) {
        if (type_ != Type::Array) { type_ = Type::Array; array_.clear(); }
        array_.push_back(v);
    }
    void set(const std::string& key, const Json& v) {
        if (type_ != Type::Object) { type_ = Type::Object; object_.clear(); }
        object_[key] = v;
    }

    std::string dump() const {
        std::string out;
        dumpInto(out);
        return out;
    }

    static Json parse(const std::string& text) {
        Parser p(text);
        Json v = p.parseValue();
        p.skipWs();
        if (!p.atEnd()) throw std::runtime_error("Trailing characters after JSON value");
        return v;
    }

private:
    void dumpInto(std::string& out) const {
        switch (type_) {
            case Type::Null: out += "null"; break;
            case Type::Bool: out += bool_ ? "true" : "false"; break;
            case Type::Number: {
                double d = number_;
                long long i = static_cast<long long>(d);
                if (static_cast<double>(i) == d && d > -9e15 && d < 9e15) {
                    out += std::to_string(i);
                } else {
                    char buf[64];
                    std::snprintf(buf, sizeof(buf), "%.10g", d);
                    out += buf;
                }
                break;
            }
            case Type::String: {
                out += '"';
                for (char c : string_) {
                    switch (c) {
                        case '"': out += "\\\""; break;
                        case '\\': out += "\\\\"; break;
                        case '\n': out += "\\n"; break;
                        case '\r': out += "\\r"; break;
                        case '\t': out += "\\t"; break;
                        default:
                            if (static_cast<unsigned char>(c) < 0x20) {
                                char buf[8];
                                std::snprintf(buf, sizeof(buf), "\\u%04x", c);
                                out += buf;
                            } else {
                                out += c;
                            }
                    }
                }
                out += '"';
                break;
            }
            case Type::Array: {
                out += '[';
                bool first = true;
                for (const auto& v : array_) {
                    if (!first) out += ',';
                    first = false;
                    v.dumpInto(out);
                }
                out += ']';
                break;
            }
            case Type::Object: {
                out += '{';
                bool first = true;
                for (const auto& kv : object_) {
                    if (!first) out += ',';
                    first = false;
                    Json key(kv.first);
                    key.dumpInto(out);
                    out += ':';
                    kv.second.dumpInto(out);
                }
                out += '}';
                break;
            }
        }
    }

    struct Parser {
        const std::string& s;
        size_t pos = 0;
        explicit Parser(const std::string& text) : s(text) {}
        bool atEnd() const { return pos >= s.size(); }
        void skipWs() {
            while (pos < s.size() && (s[pos] == ' ' || s[pos] == '\t' || s[pos] == '\n' || s[pos] == '\r')) ++pos;
        }
        char peek() {
            skipWs();
            if (pos >= s.size()) throw std::runtime_error("Unexpected end of JSON");
            return s[pos];
        }
        Json parseValue() {
            char c = peek();
            if (c == '{') return parseObject();
            if (c == '[') return parseArray();
            if (c == '"') { Json j; j.type_ = Type::String; j.string_ = parseString(); return j; }
            if (c == 't') { expect("true"); Json j(true); return j; }
            if (c == 'f') { expect("false"); Json j(false); return j; }
            if (c == 'n') { expect("null"); return Json(); }
            return parseNumber();
        }
        void expect(const char* lit) {
            size_t n = std::char_traits<char>::length(lit);
            if (s.compare(pos, n, lit) != 0) throw std::runtime_error("Invalid JSON literal");
            pos += n;
        }
        Json parseObject() {
            Json j = Json::object();
            ++pos; // {
            if (peek() == '}') { ++pos; return j; }
            while (true) {
                if (peek() != '"') throw std::runtime_error("Expected object key");
                std::string key = parseString();
                if (peek() != ':') throw std::runtime_error("Expected ':' in object");
                ++pos;
                j.set(key, parseValue());
                char c = peek();
                if (c == ',') { ++pos; continue; }
                if (c == '}') { ++pos; break; }
                throw std::runtime_error("Expected ',' or '}' in object");
            }
            return j;
        }
        Json parseArray() {
            Json j = Json::array();
            ++pos; // [
            if (peek() == ']') { ++pos; return j; }
            while (true) {
                j.push(parseValue());
                char c = peek();
                if (c == ',') { ++pos; continue; }
                if (c == ']') { ++pos; break; }
                throw std::runtime_error("Expected ',' or ']' in array");
            }
            return j;
        }
        std::string parseString() {
            ++pos; // opening quote
            std::string out;
            while (pos < s.size()) {
                char c = s[pos++];
                if (c == '"') return out;
                if (c == '\\' && pos < s.size()) {
                    char e = s[pos++];
                    switch (e) {
                        case '"': out += '"'; break;
                        case '\\': out += '\\'; break;
                        case '/': out += '/'; break;
                        case 'b': out += '\b'; break;
                        case 'f': out += '\f'; break;
                        case 'n': out += '\n'; break;
                        case 'r': out += '\r'; break;
                        case 't': out += '\t'; break;
                        case 'u': {
                            if (pos + 4 > s.size()) throw std::runtime_error("Bad \\u escape");
                            unsigned code = 0;
                            for (int i = 0; i < 4; ++i) {
                                char h = s[pos++];
                                code <<= 4;
                                if (h >= '0' && h <= '9') code += static_cast<unsigned>(h - '0');
                                else if (h >= 'a' && h <= 'f') code += static_cast<unsigned>(h - 'a' + 10);
                                else if (h >= 'A' && h <= 'F') code += static_cast<unsigned>(h - 'A' + 10);
                                else throw std::runtime_error("Bad hex in \\u escape");
                            }
                            // Encode as UTF-8 (BMP only; surrogate pairs not expected in this API).
                            if (code < 0x80) {
                                out += static_cast<char>(code);
                            } else if (code < 0x800) {
                                out += static_cast<char>(0xC0 | (code >> 6));
                                out += static_cast<char>(0x80 | (code & 0x3F));
                            } else {
                                out += static_cast<char>(0xE0 | (code >> 12));
                                out += static_cast<char>(0x80 | ((code >> 6) & 0x3F));
                                out += static_cast<char>(0x80 | (code & 0x3F));
                            }
                            break;
                        }
                        default: throw std::runtime_error("Bad escape in string");
                    }
                } else {
                    out += c;
                }
            }
            throw std::runtime_error("Unterminated string");
        }
        Json parseNumber() {
            size_t start = pos;
            if (pos < s.size() && s[pos] == '-') ++pos;
            while (pos < s.size() && (std::isdigit(static_cast<unsigned char>(s[pos])) || s[pos] == '.' ||
                                      s[pos] == 'e' || s[pos] == 'E' || s[pos] == '+' || s[pos] == '-'))
                ++pos;
            if (start == pos) throw std::runtime_error("Invalid JSON value");
            Json j;
            j.type_ = Type::Number;
            j.number_ = std::stod(s.substr(start, pos - start));
            return j;
        }
    };

    Type type_;
    bool bool_ = false;
    double number_ = 0.0;
    std::string string_;
    std::vector<Json> array_;
    std::map<std::string, Json> object_;
};
