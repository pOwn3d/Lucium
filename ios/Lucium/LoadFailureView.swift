import LuciumKit
import SwiftUI

/// The screen of a page that did not load: what happened in one sentence, and the one action that fits it (`LoadFailure.action`). It replaces the blank page WebKit leaves.
/// The Mac says the same things in `src/shared/error-pages.ts`; a refused certificate keeps its own prompt (`PrivacyScreen`).
struct LoadFailureView: View {
    let failure: LoadFailure
    let retry: () -> Void
    /// « Open over HTTP » for a device of the person's own network whose secure connection failed (`LoadFailure.httpAddress`).
    var openOverHttp: () -> Void = {}
    /// « Change the address » for a `.local` name that did not answer: the command bar opens with the address, to replace the name by the IP address.
    var editAddress: () -> Void = {}
    /// « Go back » for a refused certificate, offered only when there is a page to go back to.
    var goBack: () -> Void = {}
    var canGoBack = false
    /// « Delete the cookies of this site » for a loop of redirects: asks first (`SiteDataFlow`).
    var eraseSiteData: () -> Void = {}
    var isPrivate = false
    /// « Search for … » for an address that is not one.
    var search: () -> Void = {}
    @Environment(\.openURL) private var openURL
    @Environment(\.dynamicTypeSize) private var typeSize
    @State private var showsDetail = false

    var body: some View {
        ScrollView {
            VStack(spacing: 16) {
                Image(failure.iconName)
                    .renderingMode(.template)
                    .resizable().scaledToFit().frame(width: 40, height: 40)
                    .foregroundStyle(.secondaryText)
                    .frame(width: 72, height: 72)
                    .background(.fill.tertiary, in: Circle())
                    .accessibilityHidden(true)
                Text(failure.isUnreachableLocalDevice ? "loadfailure.local-device.title" : Self.title(failure.kind))
                    .font(.title2.bold())
                    .multilineTextAlignment(.center)
                    .accessibilityAddTraits(.isHeader)
                // At the largest sizes the sentences push the buttons off the screen: they come first then.
                if typeSize.isAccessibilitySize { buttons }
                Text(failure.isUnreachableLocalDevice ? "loadfailure.local-device.text \(HostLines.unbroken(failure.site))" : Self.text(failure.kind, site: HostLines.unbroken(failure.site)))
                    .font(.body)
                    .foregroundStyle(.secondaryText)
                    .multilineTextAlignment(.center)
                if failure.suggestsLocalNetworkSettings {
                    // iOS keeps a refused « Local Network » permission to itself: the page just does not load. The sentence says so, once, and the button
                    // goes to the Settings of the application (the Mac says the same in `errpage.sur-macos-lucium-doit-etre-autorise-a`).
                    Text("loadfailure.local-network.hint")
                        .font(.callout)
                        .foregroundStyle(.secondaryText)
                        .multilineTextAlignment(.center)
                }
                if failure.suggestsIpAddress {
                    Text("loadfailure.local-name.hint")
                        .font(.callout)
                        .foregroundStyle(.secondaryText)
                        .multilineTextAlignment(.center)
                }
                if !typeSize.isAccessibilitySize { buttons }
                if let detail = failure.detail { details(detail) }
            }
            .padding(24)
            .frame(maxWidth: 560)
            .frame(maxWidth: .infinity)
        }
        .scrollBounceBehavior(.basedOnSize)
        .background(Color(.systemBackground))
        .accessibilityElement(children: .contain)
    }

    /// What can be done about the failure.
    @ViewBuilder private var buttons: some View {
        if let action = failure.action(canGoBack: canGoBack, isPrivate: isPrivate) {
            Button(action: handler(action)) {
                Text(Self.label(action, site: HostLines.unbroken(failure.site))).frame(maxWidth: .infinity, minHeight: 44).foregroundStyle(.onAccent)
            }
            .buttonStyle(.borderedProminent)
            .tint(AccentFill())
            .frame(maxWidth: 360)
            .padding(.top, 8)
        }
        if let second = failure.secondaryAction(canGoBack: canGoBack, isPrivate: isPrivate) {
            Button(action: handler(second)) {
                Text(Self.label(second, site: HostLines.unbroken(failure.site))).frame(maxWidth: .infinity, minHeight: 44).foregroundStyle(.accentText)
            }
            .buttonStyle(.bordered)
            .frame(maxWidth: 360)
        }
        if failure.httpAddress != nil {
            Button(action: openOverHttp) {
                Text("privacy.refused.http").frame(maxWidth: .infinity, minHeight: 44).foregroundStyle(.accentText)
            }
            .buttonStyle(.bordered)
            .frame(maxWidth: 360)
        }
        if failure.suggestsIpAddress, failure.editableAddress != nil, failure.action(canGoBack: canGoBack, isPrivate: isPrivate) != .editAddress {
            Button(action: editAddress) {
                Text("loadfailure.edit-address").frame(maxWidth: .infinity, minHeight: 44).foregroundStyle(.accentText)
            }
            .buttonStyle(.bordered)
            .frame(maxWidth: 360)
        }
        if failure.suggestsLocalNetworkSettings, let settings = URL(string: UIApplication.openSettingsURLString) {
            Button { openURL(settings) } label: {
                Text("loadfailure.local-network.settings").frame(maxWidth: .infinity, minHeight: 44).foregroundStyle(.accentText)
            }
            .buttonStyle(.bordered)
            .frame(maxWidth: 360)
        }
    }

    /// What the system said, to read out when the page does not load and nothing says why (selectable, so that it can be copied). Folded: it means
    /// nothing to most people.
    private func details(_ detail: String) -> some View {
        VStack(spacing: Gap.s) {
            Button { showsDetail.toggle() } label: {
                HStack(spacing: Gap.xs) {
                    Text("loadfailure.details")
                    IconView(.chevron, size: 12).rotationEffect(.degrees(showsDetail ? 90 : 0))
                }
                .font(.footnote)
                .foregroundStyle(.secondaryText)
                .frame(minHeight: 44)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityValue(Text(showsDetail ? "sidebar.folder.open" : "sidebar.folder.closed"))
            if showsDetail {
                Text("loadfailure.detail \(detail)")
                    .font(.footnote)
                    .foregroundStyle(.secondaryText)
                    .multilineTextAlignment(.center)
                    .textSelection(.enabled)
            }
        }
    }

    private func handler(_ action: LoadFailure.Action) -> () -> Void {
        switch action {
        case .retry: retry
        case .editAddress: editAddress
        case .goBack: goBack
        case .eraseSiteData: eraseSiteData
        case .search: search
        }
    }

    static func label(_ action: LoadFailure.Action, site: String = "") -> LocalizedStringKey {
        switch action {
        case .retry: "loadfailure.retry"
        case .editAddress: "loadfailure.edit-address"
        case .goBack: "loadfailure.go-back"
        case .eraseSiteData: "loadfailure.erase-site-data"
        case .search: "loadfailure.search \(site)"
        }
    }

    /// Written out key by key: the catalogue test reads the keys from the sources, and a key built from the kind would be invisible to it.
    static func title(_ kind: LoadFailure.Kind) -> LocalizedStringKey {
        switch kind {
        case .offline: "loadfailure.offline.title"
        case .hostNotFound: "loadfailure.host-not-found.title"
        case .timedOut: "loadfailure.timed-out.title"
        case .cannotConnect: "loadfailure.cannot-connect.title"
        case .connectionLost: "loadfailure.connection-lost.title"
        case .tooManyRedirects: "loadfailure.too-many-redirects.title"
        case .badAddress: "loadfailure.bad-address.title"
        case .secureConnection: "loadfailure.secure-connection.title"
        case .certificate: "loadfailure.certificate.title"
        case .processEnded: "loadfailure.process-ended.title"
        case .other: "loadfailure.other.title"
        }
    }

    static func text(_ kind: LoadFailure.Kind, site: String) -> LocalizedStringKey {
        switch kind {
        case .offline: "loadfailure.offline.text \(site)"
        case .hostNotFound: "loadfailure.host-not-found.text \(site)"
        case .timedOut: "loadfailure.timed-out.text \(site)"
        case .cannotConnect: "loadfailure.cannot-connect.text \(site)"
        case .connectionLost: "loadfailure.connection-lost.text \(site)"
        case .tooManyRedirects: "loadfailure.too-many-redirects.text \(site)"
        case .badAddress: "loadfailure.bad-address.text \(site)"
        case .secureConnection: "loadfailure.secure-connection.text \(site)"
        case .certificate: "loadfailure.certificate.text \(site)"
        case .processEnded: "loadfailure.process-ended.text \(site)"
        case .other: "loadfailure.other.text \(site)"
        }
    }
}
