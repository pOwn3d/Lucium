/// What a page is told the browser is. A bare `WKWebView` sends the agent of an embedded view (no `Version/…`, no `Safari/…`), which some sites refuse
/// (sign-in pages) or serve a lesser version to; every browser of iOS sends the Safari shape.
public enum BrowserIdentity {
    /// The tail WebKit appends to its own agent (`WKWebViewConfiguration.applicationNameForUserAgent`). The version is the system's: the engine is the
    /// system's WebKit.
    public static func applicationName(major: Int, minor: Int) -> String { "Version/\(major).\(minor) Mobile/15E148 Safari/604.1" }
}
