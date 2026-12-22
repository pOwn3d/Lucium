// Whether this copy runs from a package of the Microsoft Store (MSIX). Electron sets `process.windowsStore` when the process has a package identity.
// Such a copy is updated by the Store alone: Lucium reads no update address and installs nothing (shell/update-source.ts).

export const isStorePackage = (): boolean => process.windowsStore === true
