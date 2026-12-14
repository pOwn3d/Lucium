import SwiftUI

extension View {
    /// For a representable that places a view it does not own: SwiftUI keeps the first view it was given for as long as the identity stays, so
    /// the identity has to be the view itself (a tab gets a new web view when its data store changes).
    public func identity(ofHosted view: AnyObject) -> some View { id(ObjectIdentifier(view)) }
}
