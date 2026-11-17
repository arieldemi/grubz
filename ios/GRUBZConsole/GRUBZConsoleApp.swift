import SwiftUI

@main
struct GRUBZConsoleApp: App {
    var body: some Scene {
        WindowGroup {
            ConsoleScreen()
                .tint(.grubzGreen)
        }
    }
}

extension Color {
    static let grubzGreen = Color(red: 47 / 255, green: 125 / 255, blue: 82 / 255)
}
