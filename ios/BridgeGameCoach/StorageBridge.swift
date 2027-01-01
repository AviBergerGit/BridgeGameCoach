import Foundation
import WebKit

/// Keeps the web app's local data in UserDefaults.
///
/// The web app uses localStorage for one thing: a copy of the record it loaded for the name typed
/// at the start (game history, the twelve settings, the saved deal). Cloud save on Supabase is the
/// real store; the local copy is what makes the app work when the phone is offline.
///
/// On the custom scheme localStorage normally works on its own and this bridge does nothing. When
/// it does not (some iOS versions refuse storage for non-http origins), the injected script swaps in
/// a localStorage built on this bridge, so data still survives relaunch.
final class StorageBridge: NSObject {
    static let messageName = "bgcStorage"
    private static let defaultsKey = "bgc.localStorage"

    private var data: [String: String] {
        get { UserDefaults.standard.dictionary(forKey: Self.defaultsKey) as? [String: String] ?? [:] }
        set { UserDefaults.standard.set(newValue, forKey: Self.defaultsKey) }
    }

    /// Runs before the page's own scripts: seeds the stored values and, if localStorage is not
    /// usable, installs the replacement.
    func seedUserScript() -> WKUserScript {
        let seed = data
        let json = (try? JSONSerialization.data(withJSONObject: seed, options: []))
            .flatMap { String(data: $0, encoding: .utf8) } ?? "{}"
        let source = """
        window.__bgcStorageSeed = \(json);
        (function () {
          var data = window.__bgcStorageSeed || {};
          var usable = true;
          try {
            window.localStorage.setItem('__bgcProbe', '1');
            window.localStorage.removeItem('__bgcProbe');
          } catch (e) { usable = false; }
          if (usable) { return; }
          var post = function (m) {
            try { window.webkit.messageHandlers.\(Self.messageName).postMessage(m); } catch (e) {}
          };
          var api = {
            getItem: function (k) {
              k = String(k);
              return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null;
            },
            setItem: function (k, v) {
              k = String(k); v = String(v);
              data[k] = v;
              post({ op: 'set', key: k, value: v });
            },
            removeItem: function (k) {
              k = String(k);
              delete data[k];
              post({ op: 'remove', key: k });
            },
            clear: function () {
              data = {};
              post({ op: 'clear' });
            },
            key: function (i) {
              var keys = Object.keys(data);
              return i >= 0 && i < keys.length ? keys[i] : null;
            }
          };
          try {
            Object.defineProperty(api, 'length', { get: function () { return Object.keys(data).length; } });
            Object.defineProperty(window, 'localStorage', { value: api, configurable: true });
          } catch (e) {
            try { window.localStorage = api; } catch (e2) {}
          }
        })();
        """
        return WKUserScript(source: source, injectionTime: .atDocumentStart, forMainFrameOnly: true)
    }

    func handle(_ body: Any) {
        guard let message = body as? [String: Any], let op = message["op"] as? String else { return }
        var store = data
        switch op {
        case "set":
            if let key = message["key"] as? String, let value = message["value"] as? String {
                store[key] = value
            }
        case "remove":
            if let key = message["key"] as? String { store.removeValue(forKey: key) }
        case "clear":
            store = [:]
        default:
            return
        }
        data = store
    }
}
