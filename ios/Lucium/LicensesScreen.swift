import LuciumKit
import SwiftUI

/// What the application owes to the people whose work it carries: its own licence, and, for every filter list built into it, the title,
/// the author, the licence, the source and the date of the copy (docs/ios.md, "Licences des listes embarquées"). The entries come from the
/// registry the build step wrote next to the lists, so the screen has no copy written by hand. A page of the settings screen: it is pushed on its
/// navigation stack.
struct LicensesScreen: View {
    private let registry: FilterListRegistry?
    private let problem: Error?

    init(lists: EmbeddedLists? = nil) {
        if let lists {
            registry = lists.registry
            problem = nil
        } else {
            do {
                registry = try EmbeddedLists.load()?.registry
                problem = nil
            } catch {
                // A registry that cannot be read is told on the screen, not hidden: the person sees that the credits are missing.
                registry = nil
                problem = error
                print("[licenses] the registry of the filter lists cannot be read: \(error)")
            }
        }
    }

    var body: some View {
        List {
            Section {
                WholeWords("licenses.app.summary")
                ForEach(LicenseText.allCases) { text in
                    NavigationLink { LicenseTextScreen(text: text) } label: { WholeWords(text.label) }
                }
            } header: {
                Text("licenses.app.header").foregroundStyle(.secondaryText)
            }
            Section {
                if let registry {
                    ForEach(registry.lists) { list in FilterListRow(list: list) }
                } else {
                    Text(problem == nil ? "licenses.lists.none" : "licenses.lists.unreadable")
                }
            } header: {
                Text("licenses.lists.header").foregroundStyle(.secondaryText)
            } footer: {
                // It speaks of the lists shown above: a copy without them, or whose registry cannot be read, must not say they are built in.
                if registry != nil { Text("licenses.lists.footer").foregroundStyle(.secondaryText) }
            }
        }
        .navigationTitle("licenses.title")
        .navigationBarTitleDisplayMode(.inline)
    }
}

/// One list: its title, who wrote it, under what licence, where it comes from, and which copy this is.
private struct FilterListRow: View {
    let list: FilterListEntry
    @Environment(\.locale) private var locale

    var body: some View {
        let language = locale.language.languageCode?.identifier
        let author = list.author.text(forLanguageCode: language)
        let license = list.license.text(forLanguageCode: language)
        let copy = list.fetchedDate?.formatted(.dateTime.day().month(.abbreviated).year().locale(locale)) ?? list.fetchedAt
        let rules = list.rules.formatted(.number.locale(locale))
        VStack(alignment: .leading, spacing: Gap.xs) {
            Text(list.title.text(forLanguageCode: language)).font(.headline)
            Text("licenses.list.author \(author)")
            Text("licenses.list.license \(license)")
            Text("licenses.list.copy \(copy)")
            Text("licenses.list.rules \(rules)").foregroundStyle(.secondaryText)
            if let source = URL(string: list.sourceUrl) { Link("licenses.list.source", destination: source) }
            if let terms = URL(string: list.licenseUrl) { Link("licenses.list.terms", destination: terms) }
        }
        .font(.subheadline)
        .padding(.vertical, Gap.hair)
    }
}

/// The texts of the project's own licence, shown whole: the GPL, the notice, and the additional permission for the App Store. They are
/// copies of the files at the root of the repository, put in the bundle by `project.yml`.
enum LicenseText: CaseIterable, Identifiable {
    case license, notice, permission

    var id: Self { self }

    /// The name of the file in the bundle.
    var resource: String {
        switch self {
        case .license: "LICENSE"
        case .notice: "NOTICE"
        case .permission: "ADDITIONAL-PERMISSION-APP-STORE.txt"
        }
    }

    /// The same key, to be read as words (`WholeWords`).
    var label: String.LocalizationValue {
        switch self {
        case .license: "licenses.text.license"
        case .notice: "licenses.text.notice"
        case .permission: "licenses.text.permission"
        }
    }

    var title: LocalizedStringKey {
        switch self {
        case .license: "licenses.text.license"
        case .notice: "licenses.text.notice"
        case .permission: "licenses.text.permission"
        }
    }

    func contents(in bundle: Bundle = .main) -> String? {
        bundle.url(forResource: resource, withExtension: nil).flatMap { try? String(contentsOf: $0, encoding: .utf8) }
    }
}

private struct LicenseTextScreen: View {
    let text: LicenseText

    var body: some View {
        ScrollView {
            if let contents = text.contents() {
                // Paragraph by paragraph: one view holding the whole GPL is not drawn at the largest sizes, and its hard breaks left a ragged edge.
                let paragraphs = TextReflow.paragraphs(contents)
                LazyVStack(alignment: .leading, spacing: Gap.m) {
                    ForEach(paragraphs.indices, id: \.self) { index in
                        Text(verbatim: paragraphs[index]).font(.footnote).textSelection(.enabled).frame(maxWidth: .infinity, alignment: .leading)
                    }
                }
                .padding()
            } else {
                Text("licenses.text.missing").padding()
            }
        }
        .navigationTitle(text.title)
        .navigationBarTitleDisplayMode(.inline)
    }
}
