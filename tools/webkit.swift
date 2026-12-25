// Opens a page in WebKit, the engine behind Safari and every iPhone browser, in a window nobody sees.
// tools/webkit.cjs compiles and runs this: <url> <width> <height> <light|dark> <start.js> <script.js> <screenshot-dir>
// start.js runs before the page's own scripts. script.js is the body of an async function; it can use
// log(...), await shot(name) and await size(w, h).
import Cocoa
@preconcurrency import WebKit

let a = CommandLine.arguments
let url = URL(string: a[1])!, width = Double(a[2])!, height = Double(a[3])!
let start = try! String(contentsOfFile: a[5], encoding: .utf8), script = try! String(contentsOfFile: a[6], encoding: .utf8), out = a[7]
setbuf(stdout, nil)

final class Runner: NSObject, WKNavigationDelegate, WKScriptMessageHandlerWithReply {
  var web: WKWebView!, window: NSWindow!, begun = false
  func begin() {
    let c = WKWebViewConfiguration()
    c.websiteDataStore = .nonPersistent()
    let u = c.userContentController
    u.addScriptMessageHandler(self, contentWorld: .page, name: "tool")
    let tools = """
    window.log = (...x) => webkit.messageHandlers.tool.postMessage({ log: x.map(v => typeof v === 'string' ? v : JSON.stringify(v)).join(' ') });
    window.shot = name => webkit.messageHandlers.tool.postMessage({ shot: name });
    window.size = (w, h) => webkit.messageHandlers.tool.postMessage({ w, h });
    addEventListener('error', e => log('PAGE ERROR', e.message || 'a file did not load', (e.filename || '') + ':' + (e.lineno || '')));
    addEventListener('unhandledrejection', e => log('UNHANDLED', String(e.reason && e.reason.stack || e.reason)));
    for (const k of ['error', 'warn']) { const f = console[k]; console[k] = (...x) => { log('CONSOLE', k, x.map(String).join(' ')); f.apply(console, x); }; }
    """
    u.addUserScript(WKUserScript(source: tools + "\n" + start, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    web = WKWebView(frame: NSRect(x: 0, y: 0, width: width, height: height), configuration: c)
    web.navigationDelegate = self
    web.setValue(false, forKey: "windowOcclusionDetectionEnabled") // or an unseen page would pause its animations
    window = NSWindow(contentRect: NSRect(x: -20000, y: -20000, width: width, height: height), styleMask: .borderless, backing: .buffered, defer: false)
    window.appearance = NSAppearance(named: a[4] == "dark" ? .darkAqua : .aqua)
    window.contentView = web
    window.orderBack(nil)
    web.load(URLRequest(url: url))
    DispatchQueue.main.asyncAfter(deadline: .now() + 50) { print("TIMED OUT"); exit(3) }
  }
  func webView(_ w: WKWebView, didFinish n: WKNavigation!) {
    if begun { return }
    begun = true
    web.callAsyncJavaScript(script, arguments: [:], in: nil, in: .page) { r in
      switch r {
      case .success(let v): if let v = v as? String { print(v) }; exit(0)
      case .failure(let e): print("SCRIPT FAILED", (e as NSError).userInfo["WKJavaScriptExceptionMessage"] ?? e, (e as NSError).userInfo["WKJavaScriptExceptionLineNumber"] ?? ""); exit(1)
      }
    }
  }
  func webView(_ w: WKWebView, didFailProvisionalNavigation n: WKNavigation!, withError e: Error) { print("DID NOT LOAD", e.localizedDescription); exit(2) }
  func userContentController(_ u: WKUserContentController, didReceive m: WKScriptMessage, replyHandler: @escaping (Any?, String?) -> Void) {
    let b = m.body as! [String: Any]
    if let s = b["log"] as? String { print(s); return replyHandler(true, nil) }
    if let w = b["w"] as? Double, let h = b["h"] as? Double {
      window.setContentSize(NSSize(width: w, height: h))
      return DispatchQueue.main.asyncAfter(deadline: .now() + 0.15) { replyHandler(true, nil) }
    }
    if let n = b["shot"] as? String {
      let c = WKSnapshotConfiguration()
      c.afterScreenUpdates = true
      web.takeSnapshot(with: c) { im, e in
        if let im = im, let t = im.tiffRepresentation, let r = NSBitmapImageRep(data: t), let p = r.representation(using: .png, properties: [:]) {
          try? p.write(to: URL(fileURLWithPath: out + "/" + n + ".png"))
          replyHandler(true, nil)
        } else { replyHandler(nil, "no picture: \(String(describing: e))") }
      }
    }
  }
}
let app = NSApplication.shared
app.setActivationPolicy(.accessory) // no Dock icon, and it never takes the keyboard
let runner = Runner()
runner.begin()
app.run()
