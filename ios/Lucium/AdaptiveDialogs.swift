import SwiftUI

/// The dialogs of the application. The system's alert and popover are too narrow for the accessibility sizes of text (their words and buttons are cut,
/// a field lies over its buttons): from the first of those sizes each dialog is a sheet that scrolls (audit of 24 December 2026, choice 10).

/// One button of a dialog, besides the one that leaves it.
struct DialogChoice {
    let title: Text
    var role: ButtonRole?
    let run: @MainActor () -> Void

    init(_ title: Text, role: ButtonRole? = nil, run: @escaping @MainActor () -> Void) {
        self.title = title
        self.role = role
        self.run = run
    }
}

extension View {
    /// A question with its answers (the system's confirmation dialog at the usual sizes).
    func adaptiveConfirmation<Value>(_ title: Text, presenting value: Binding<Value?>, cancel: LocalizedStringKey = "tabs.cancel",
                                     choices: @escaping (Value) -> [DialogChoice], message: @escaping (Value) -> Text? = { _ in nil }) -> some View {
        modifier(AdaptiveDialog(isAlert: false, title: title, value: value, cancel: cancel, choices: choices, message: message))
    }

    func adaptiveConfirmation(_ title: Text, isPresented: Binding<Bool>, cancel: LocalizedStringKey = "tabs.cancel",
                              choices: @escaping () -> [DialogChoice], message: Text? = nil) -> some View {
        adaptiveConfirmation(title, presenting: isPresented.asValue, cancel: cancel, choices: { _ in choices() }, message: { _ in message })
    }

    /// Something the person is told (the system's alert at the usual sizes). `close` is the button that only leaves.
    func adaptiveAlert<Value>(_ title: Text, presenting value: Binding<Value?>, close: LocalizedStringKey,
                              choices: @escaping (Value) -> [DialogChoice] = { _ in [] }, message: @escaping (Value) -> Text? = { _ in nil }) -> some View {
        modifier(AdaptiveDialog(isAlert: true, title: title, value: value, cancel: close, choices: choices, message: message))
    }

    func adaptiveAlert(_ title: Text, isPresented: Binding<Bool>, close: LocalizedStringKey, message: Text? = nil) -> some View {
        adaptiveAlert(title, presenting: isPresented.asValue, close: close, message: { _ in message })
    }

    /// A name to type: an alert with a field, or a sheet with the title, the field and the two buttons on lines of their own.
    func namePrompt(_ title: LocalizedStringKey, isPresented: Binding<Bool>, text: Binding<String>, placeholder: LocalizedStringKey,
                    confirm: LocalizedStringKey, message: LocalizedStringKey? = nil, cancel: LocalizedStringKey = "tabs.cancel",
                    action: @escaping () -> Void) -> some View {
        modifier(NamePrompt(title: title, shown: isPresented, text: text, placeholder: placeholder, confirm: confirm, message: message,
                            cancel: cancel, action: action))
    }
}

private extension View {
    /// The title of a dialog stops growing at the third accessibility size (over twice the usual one): past it a long word of a title is wider than the
    /// sheet and is hyphenated (« synchronisa-tion »). Its title is a `Text` built by the caller, which `WholeWords` cannot read.
    func dialogHeading() -> some View { dynamicTypeSize(...DynamicTypeSize.accessibility3) }
}

private extension Binding where Value == Bool {
    /// A flag seen as "a value or none", so that both kinds of dialog are one.
    var asValue: Binding<Bool?> { Binding<Bool?>(get: { wrappedValue ? true : nil }, set: { wrappedValue = $0 != nil }) }
}

private struct AdaptiveDialog<Value>: ViewModifier {
    let isAlert: Bool
    let title: Text
    @Binding var value: Value?
    let cancel: LocalizedStringKey
    let choices: (Value) -> [DialogChoice]
    let message: (Value) -> Text?
    @Environment(\.dynamicTypeSize) private var typeSize

    func body(content: Content) -> some View {
        let large = typeSize.isAccessibilitySize
        Group {
            if isAlert {
                content.alert(title, isPresented: shown(!large), presenting: value, actions: buttons, message: words)
            } else {
                content.confirmationDialog(title, isPresented: shown(!large), titleVisibility: .visible, presenting: value, actions: buttons, message: words)
            }
        }
        .sheet(isPresented: shown(large)) { sheet }
    }

    private func shown(_ wanted: Bool) -> Binding<Bool> {
        Binding(get: { wanted && value != nil }, set: { if !$0 { value = nil } })
    }

    @ViewBuilder private func buttons(_ presented: Value) -> some View {
        let choices = choices(presented)
        ForEach(choices.indices, id: \.self) { index in
            Button(role: choices[index].role) { choices[index].run() } label: { choices[index].title }
        }
        Button(cancel, role: .cancel) {}
    }

    @ViewBuilder private func words(_ presented: Value) -> some View {
        if let message = message(presented) { message }
    }

    private var sheet: some View {
        ScrollView {
            if let presented = value {
                let choices = choices(presented)
                VStack(alignment: .leading, spacing: Gap.l) {
                    title.font(.headline).dialogHeading().accessibilityAddTraits(.isHeader)
                    words(presented)
                    ForEach(choices.indices, id: \.self) { index in
                        // The action runs while the value is still there, then the sheet goes.
                        Button(role: choices[index].role) {
                            choices[index].run()
                            value = nil
                        } label: {
                            choices[index].title.frame(maxWidth: .infinity, minHeight: 44)
                                .foregroundStyle(choices[index].role == .destructive ? AnyShapeStyle(Color.danger) : AnyShapeStyle(.accentText))
                        }
                        .buttonStyle(.bordered)
                    }
                    Button { value = nil } label: { Text(cancel).frame(maxWidth: .infinity, minHeight: 44) }
                        .buttonStyle(.bordered)
                }
                .padding(Gap.xl)
            }
        }
        .presentationDetents([.large])
    }
}

private struct NamePrompt: ViewModifier {
    let title: LocalizedStringKey
    @Binding var shown: Bool
    @Binding var text: String
    let placeholder: LocalizedStringKey
    let confirm: LocalizedStringKey
    let message: LocalizedStringKey?
    let cancel: LocalizedStringKey
    let action: () -> Void
    @Environment(\.dynamicTypeSize) private var typeSize

    func body(content: Content) -> some View {
        let large = typeSize.isAccessibilitySize
        content
            // Held by a view of its own, so that the reset of the tint stays with the alert. The system fills the preferred action with the accent of the
            // catalogue whatever the tint is, but writes its words in the tint: the accent of the space on screen there left them at 1.85:1.
            .background {
                Color.clear
                    .alert(title, isPresented: presented(!large)) {
                        TextField(placeholder, text: $text)
                        // The preferred action of the alert: filled, so that it does not look like « Cancel ».
                        Button(confirm) { action() }.keyboardShortcut(.defaultAction)
                        Button(cancel, role: .cancel) { shown = false }
                    } message: {
                        if let message { Text(message) }
                    }
                    .tint(nil)
            }
            .sheet(isPresented: presented(large)) { sheet }
    }

    private func presented(_ wanted: Bool) -> Binding<Bool> {
        Binding(get: { wanted && shown }, set: { if !$0 { shown = false } })
    }

    private var sheet: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Gap.l) {
                Text(title).font(.headline).dialogHeading().accessibilityAddTraits(.isHeader)
                if let message { Text(message) }
                TextField(placeholder, text: $text, prompt: Text(placeholder).foregroundStyle(.fieldHint))
                    .padding(Gap.m)
                    .background(.fill.tertiary, in: RoundedRectangle(cornerRadius: Radius.m, style: .continuous))
                Button {
                    action()
                    shown = false
                } label: {
                    Text(confirm).frame(maxWidth: .infinity, minHeight: 44).foregroundStyle(.onAccent)
                }
                .buttonStyle(.borderedProminent)
                .tint(AccentFill())
                Button { shown = false } label: { Text(cancel).frame(maxWidth: .infinity, minHeight: 44).foregroundStyle(.accentText) }
                    .buttonStyle(.bordered)
            }
            .padding(Gap.xl)
        }
        .presentationDetents([.large])
    }
}
