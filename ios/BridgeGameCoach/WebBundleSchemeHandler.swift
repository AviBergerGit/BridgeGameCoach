import Foundation
import WebKit

/// Serves the files inside the app bundle under bgc://app/... so the page has a normal origin.
final class WebBundleSchemeHandler: NSObject, WKURLSchemeHandler {
    static let scheme = "bgc"
    static let host = "app"

    private static let mimeTypes: [String: String] = [
        "html": "text/html; charset=utf-8",
        "js": "text/javascript; charset=utf-8",
        "mjs": "text/javascript; charset=utf-8",
        "css": "text/css; charset=utf-8",
        "json": "application/json; charset=utf-8",
        "png": "image/png",
        "jpg": "image/jpeg",
        "jpeg": "image/jpeg",
        "gif": "image/gif",
        "svg": "image/svg+xml",
        "ico": "image/x-icon",
        "woff2": "font/woff2",
        "mp3": "audio/mpeg",
        "wav": "audio/wav",
        "txt": "text/plain; charset=utf-8",
        "webmanifest": "application/manifest+json",
    ]

    func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
        guard let url = urlSchemeTask.request.url else {
            finish(urlSchemeTask, status: 400, body: Data())
            return
        }

        var path = url.path
        if path.isEmpty || path == "/" { path = "/index.html" }
        // Drop any query and refuse anything that tries to climb out of the bundle.
        path = path.removingPercentEncoding ?? path
        if path.contains("..") {
            finish(urlSchemeTask, status: 403, body: Data())
            return
        }

        let relative = String(path.dropFirst()) // "index.html", "img/ace_club.png", ...
        let directory = (relative as NSString).deletingLastPathComponent
        let fileName = (relative as NSString).lastPathComponent
        let ext = (fileName as NSString).pathExtension
        let base = (fileName as NSString).deletingPathExtension
        let subdirectory = directory.isEmpty ? "Web" : "Web/" + directory

        guard let fileURL = Bundle.main.url(forResource: base,
                                            withExtension: ext.isEmpty ? nil : ext,
                                            subdirectory: subdirectory),
              let data = try? Data(contentsOf: fileURL) else {
            finish(urlSchemeTask, status: 404, body: Data("Not found".utf8))
            return
        }

        let type = WebBundleSchemeHandler.mimeTypes[ext.lowercased()] ?? "application/octet-stream"
        let headers = [
            "Content-Type": type,
            "Content-Length": String(data.count),
            "Cache-Control": "no-cache",
            "Access-Control-Allow-Origin": "*",
        ]
        let response = HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: headers)!
        urlSchemeTask.didReceive(response)
        urlSchemeTask.didReceive(data)
        urlSchemeTask.didFinish()
    }

    func webView(_ webView: WKWebView, stop urlSchemeTask: WKURLSchemeTask) {}

    private func finish(_ task: WKURLSchemeTask, status: Int, body: Data) {
        if let url = task.request.url,
           let response = HTTPURLResponse(url: url, statusCode: status, httpVersion: "HTTP/1.1",
                                          headerFields: ["Content-Type": "text/plain; charset=utf-8"]) {
            task.didReceive(response)
        }
        task.didReceive(body)
        task.didFinish()
    }
}
