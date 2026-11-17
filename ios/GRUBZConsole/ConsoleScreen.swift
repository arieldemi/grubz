import SwiftUI
import WebKit

struct ConsoleScreen: View {
    @StateObject private var model = ConsoleModel()
    @Environment(\.scenePhase) private var scenePhase

    var body: some View {
        ZStack {
            Color(uiColor: .systemGroupedBackground).ignoresSafeArea()

            ConsoleWebView(model: model)
                .ignoresSafeArea(.container, edges: .bottom)

            if model.isLoading {
                VStack {
                    ProgressView(value: model.estimatedProgress)
                        .progressViewStyle(.linear)
                    Spacer()
                }
            }

            if let failure = model.failure {
                ContentUnavailableView {
                    Label("Console unavailable", systemImage: "wifi.exclamationmark")
                } description: {
                    Text(failure)
                } actions: {
                    Button("Try Again") { model.reload() }
                        .buttonStyle(.borderedProminent)
                }
                .padding()
                .background(.regularMaterial)
            }
        }
        .onChange(of: scenePhase) { _, phase in
            if phase == .active { model.refreshIfNeeded() }
        }
    }
}

@MainActor
final class ConsoleModel: ObservableObject {
    static let productionURL = URL(string: "https://www.grubz.gr/console/")!

    @Published var isLoading = true
    @Published var estimatedProgress = 0.0
    @Published var failure: String?

    weak var webView: WKWebView?
    private var lastActiveRefresh = Date.distantPast

    func reload() {
        failure = nil
        guard let webView else { return }
        if webView.url == nil {
            webView.load(URLRequest(url: Self.productionURL))
        } else {
            webView.reload()
        }
    }

    func refreshIfNeeded() {
        guard Date().timeIntervalSince(lastActiveRefresh) > 5 * 60 else { return }
        lastActiveRefresh = Date()
        webView?.reload()
    }
}
