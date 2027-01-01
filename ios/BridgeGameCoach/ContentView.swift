import SwiftUI
import UIKit
import WebKit

/// The whole app: one WKWebView showing the bundled web build.
struct ContentView: View {
    var body: some View {
        WebView()
            .background(Color(red: 0.118, green: 0.478, blue: 0.165)) // same green as the table
            .ignoresSafeArea(edges: .bottom)
    }
}

struct WebView: UIViewRepresentable {
    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()

        // The web build is served from a custom scheme with a host, so the page has a real origin
        // (bgc://app) instead of an opaque file:// one. A real origin is what makes localStorage
        // available; a file:// load is the usual reason a WKWebView page cannot store anything.
        config.setURLSchemeHandler(WebBundleSchemeHandler(), forURLScheme: WebBundleSchemeHandler.scheme)

        // Persistent data store: cookies and any WebKit storage live in the app's container and
        // survive a relaunch.
        config.websiteDataStore = .default()
        config.defaultWebpagePreferences.allowsContentJavaScript = true

        // Safety net: if this iOS version still refuses localStorage on the custom scheme, the
        // injected script replaces window.localStorage with one backed by UserDefaults, so the
        // app's data still survives relaunch.
        let storage = StorageBridge()
        config.userContentController.addUserScript(storage.seedUserScript())
        config.userContentController.add(context.coordinator, name: StorageBridge.messageName)
        context.coordinator.storage = storage

        let webView = WKWebView(frame: .zero, configuration: config)
        webView.navigationDelegate = context.coordinator
        webView.uiDelegate = context.coordinator
        webView.allowsBackForwardNavigationGestures = false
        webView.scrollView.bounces = false
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.isOpaque = false
        webView.backgroundColor = UIColor(red: 0.118, green: 0.478, blue: 0.165, alpha: 1)

        if let start = URL(string: "\(WebBundleSchemeHandler.scheme)://\(WebBundleSchemeHandler.host)/index.html") {
            webView.load(URLRequest(url: start))
        }
        return webView
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}

    final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
        var storage: StorageBridge?

        // Any link that is not part of the bundled app (the tutorial video, the bug-report mail)
        // leaves the app and opens where the system knows it: Safari or Mail.
        func webView(_ webView: WKWebView,
                     decidePolicyFor navigationAction: WKNavigationAction,
                     decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            guard let url = navigationAction.request.url else {
                decisionHandler(.allow)
                return
            }
            if url.scheme == WebBundleSchemeHandler.scheme {
                decisionHandler(.allow)
                return
            }
            if url.scheme == "about" || url.scheme == "blob" || url.scheme == "data" {
                decisionHandler(.allow)
                return
            }
            if navigationAction.navigationType == .linkActivated || navigationAction.targetFrame == nil {
                UIApplication.shared.open(url, options: [:], completionHandler: nil)
                decisionHandler(.cancel)
                return
            }
            // Anything else (a redirect the page itself starts) stays inside the app.
            decisionHandler(.allow)
        }

        // target="_blank" links: open outside, never as a second web view inside the app.
        func webView(_ webView: WKWebView,
                     createWebViewWith configuration: WKWebViewConfiguration,
                     for navigationAction: WKNavigationAction,
                     windowFeatures: WKWindowFeatures) -> WKWebView? {
            if let url = navigationAction.request.url {
                UIApplication.shared.open(url, options: [:], completionHandler: nil)
            }
            return nil
        }

        func userContentController(_ userContentController: WKUserContentController,
                                   didReceive message: WKScriptMessage) {
            storage?.handle(message.body)
        }
    }
}
