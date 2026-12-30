import LuciumKit
import SwiftUI

/// The page of a blank tab (docs/ios.md, "La page de démarrage"): a field that opens the command bar, the favourites of the profile as tiles four to a
/// row (the sheet's own `FavoriteTile`), and under everything a short sentence about what stays on the device. It lies on the colours of the space,
/// laid pale as on the sheet of tabs. The page is drawn here, not in the web view: the view of a blank tab holds an empty document, so nothing is
/// loaded and no site's picture is fetched for a tile (they are letters, docs/ios.md §3).
struct StartView: View {
    @Bindable var model: BrowserModel
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        // A scroll view that is at least as tall as the room, so that the sentence stays at the foot of a short page and a tall one (the largest
        // text, a landscape phone) scrolls.
        GeometryReader { geometry in
            ScrollView {
                VStack(spacing: Gap.xl) {
                    if UserDefaults.standard.string(forKey: "diag") != "search" { searchField }
                    if UserDefaults.standard.string(forKey: "diag") != "favorites" { favorites }
                    Spacer(minLength: 24)
                    if UserDefaults.standard.string(forKey: "diag") != "note" { Text(privacyNote)
                        .font(.footnote)
                        .foregroundStyle(.tintedSecondaryText)
                        .multilineTextAlignment(.center)
                        .frame(maxWidth: .infinity) }
                }
                .padding(.horizontal, Gap.l)
                .padding(.top, Gap.xl)
                .padding(.bottom, Gap.l)
                // A wide window (an iPad) keeps the page as wide as a phone's, centred: four tiles across 800 points would be four large slabs.
                .frame(maxWidth: 560, minHeight: geometry.size.height, alignment: .top)
                .frame(maxWidth: .infinity)
            }
            .scrollBounceBehavior(.basedOnSize)
        }
        .background {
            ZStack {
                Color(.systemBackground)
                SpaceGradient(colors: model.colors(of: model.activeSpace))
            }
            .ignoresSafeArea(.container, edges: .top)
        }
    }

    /// The sentence at the foot: nothing leaves the device, unless the synchronisation is on with a Mac (the one exception, said where the person reads it). What it says is
    /// decided in LuciumKit (`StartPageContent.privacyNote`); the catalogue key it is read by is here.
    private var privacyNote: LocalizedStringKey {
        LocalizedStringKey(Self.privacyKey(for: StartPageContent.privacyNote(synchronizing: model.sync?.isSynchronizing ?? false)))
    }

    static func privacyKey(for note: StartPageContent.PrivacyNote) -> String {
        switch note {
        case .staysOnTheDevice: "start.privacy"
        case .staysExceptToTheMac: "start.privacy.sync"
        }
    }

    /// What a card of this page lies on: the ground, a little see-through, so that the colours of the space show round it.
    private var card: Color { Color(.systemBackground).opacity(0.72) }

    /// Not a field: a tap opens the command bar, the one place an address is typed, which the address pill of the bar opens too.
    private var searchField: some View {
        Button { model.commandBarShown = true } label: {
            HStack(spacing: 10) {
                IconView(.search, size: 18).foregroundStyle(.tintedSecondaryText)
                // As many lines as it takes: the hint is never cut, whatever the size of the text.
                WholeWords("bar.address.placeholder")
                    .font(.body)
                    .foregroundStyle(.tintedSecondaryText)
                    .multilineTextAlignment(.leading)
                    .fixedSize(horizontal: false, vertical: true)
                Spacer(minLength: 0)
            }
            .padding(.horizontal, 14)
            .padding(.vertical, Gap.s)
            .frame(minHeight: 48)
            .background(card, in: RoundedRectangle(cornerRadius: Radius.l, style: .continuous))
            .overlay { RoundedRectangle(cornerRadius: Radius.l, style: .continuous).strokeBorder(Color.primary.opacity(0.1), lineWidth: Stroke.hairline) }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }

    @ViewBuilder private var favorites: some View {
        switch model.startPage {
        case .favorites(let favorites):
            // Two to a row at the largest sizes, where a quarter of the width holds no name.
            let columns = typeSize.isAccessibilitySize ? 2 : StartPageContent.columns
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: Gap.s), count: columns), spacing: Gap.s) {
                ForEach(favorites) { favorite in FavoriteTile(model: model, favorite: favorite, height: 60, fill: card, titled: true) }
            }
            // One group for VoiceOver, named: the tiles are read as its members, by their titles.
            .accessibilityElement(children: .contain)
            .accessibilityLabel(Text("start.favorites"))
        case .noFavorites:
            Text("start.favorites.empty")
                .font(.subheadline)
                .foregroundStyle(.tintedSecondaryText)
                .multilineTextAlignment(.center)
                .frame(maxWidth: .infinity)
                .padding(.horizontal, Gap.s)
        case .privateTab:
            HStack(spacing: Gap.s) {
                ProjectIcon(name: .privateMask, size: 18)
                Text("spaces.private.detail").font(.subheadline).multilineTextAlignment(.leading)
            }
            .foregroundStyle(.tintedSecondaryText)
            .frame(maxWidth: .infinity)
            .accessibilityElement(children: .combine)
        case .hidden:
            EmptyView()
        }
    }
}
