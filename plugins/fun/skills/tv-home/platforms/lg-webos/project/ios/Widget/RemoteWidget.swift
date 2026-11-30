// The widget: the remote's lens on the icon's warm room. A tap anywhere opens the app (that is what iOS does with
// a small or Lock Screen widget; nothing here talks to the TV).
import WidgetKit
import SwiftUI

struct Now: TimelineEntry { let date = Date() }

struct Still: TimelineProvider {   // nothing on it changes: one entry, for ever
    func placeholder(in context: Context) -> Now { Now() }
    func getSnapshot(in context: Context, completion: @escaping (Now) -> Void) { completion(Now()) }
    func getTimeline(in context: Context, completion: @escaping (Timeline<Now>) -> Void) { completion(Timeline(entries: [Now()], policy: .never)) }
}

private func rgb(_ r: Double, _ g: Double, _ b: Double, _ a: Double = 1) -> Color { Color(red: r / 255, green: g / 255, blue: b / 255).opacity(a) }

struct Room: View {   // the icon's colours (scratch icon-1024.html): two warm washes over a dark slope
    var body: some View {
        GeometryReader { g in
            let w = g.size.width
            ZStack {
                LinearGradient(colors: [rgb(76, 37, 21), rgb(26, 15, 10)], startPoint: .topLeading, endPoint: .bottomTrailing)
                RadialGradient(colors: [rgb(171, 132, 33, 0.85), rgb(171, 132, 33, 0)], center: UnitPoint(x: 1.12, y: 0.62), startRadius: 0, endRadius: w * 0.9)
                RadialGradient(colors: [rgb(234, 92, 32, 0.95), rgb(234, 92, 32, 0.5), rgb(234, 92, 32, 0)], center: UnitPoint(x: 0, y: -0.1), startRadius: 0, endRadius: w * 1.15)
            }
        }
    }
}

struct Lens: View {   // the bright disc of the remote's pad
    var body: some View {
        Circle().fill(rgb(252, 246, 243, 0.94)).overlay(Circle().strokeBorder(.white.opacity(0.7), lineWidth: 1)).widgetAccentable()
    }
}

struct Face: View {
    @Environment(\.widgetFamily) private var family
    var body: some View {
        Group {
            switch family {
            case .accessoryCircular:   // Lock Screen, round: the lens in the system's frosted circle
                ZStack { AccessoryWidgetBackground(); Lens().padding(13) }
            case .accessoryRectangular:   // Lock Screen, wide: the lens and its name
                HStack(spacing: 10) { Lens().frame(width: 30, height: 30); Text("Remote").font(.system(.title3, design: .serif)); Spacer(minLength: 0) }
            default:   // home screen
                GeometryReader { g in
                    let side = min(g.size.width, g.size.height)
                    Lens().shadow(color: .black.opacity(0.45), radius: side * 0.1, y: side * 0.08)
                        .frame(width: side * 0.56, height: side * 0.56).frame(width: g.size.width, height: g.size.height)
                }
            }
        }
        .containerBackground(for: .widget) { Room() }
    }
}

@main struct RemoteWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "Remote", provider: Still()) { _ in Face() }
            .configurationDisplayName("Remote")
            .description("Opens the TV remote.")
            .supportedFamilies([.systemSmall, .accessoryCircular, .accessoryRectangular])
    }
}
