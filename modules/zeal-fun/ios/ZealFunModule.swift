import ExpoModulesCore
import Metal
import UIKit

// ─────────────────────────────────────────────────────────────────
// Expo Module — Fun Mode's 3D scenes. Drawing only: every number, button
// and decision stays in React.
//
//   ZealLifterView  the lifter made of light, holding the line as a barbell
//   ZealRidgesView  this week's heartbeat with past weeks behind it
//   ZealRoadView    the week's miles, or the run in progress, as a road of light
// ─────────────────────────────────────────────────────────────────

public class ZealFunModule: Module {
    public func definition() -> ModuleDefinition {
        Name("ZealFun")

        Function("isAvailable") { () -> Bool in MTLCreateSystemDefaultDevice() != nil }

        View(ZealLifterView.self) {
            Events("onReady", "onFail")
            Prop("motion") { (view: ZealLifterView, v: String) in view.motion = v }
            Prop("back") { (view: ZealLifterView, v: Bool) in view.back = v }
            Prop("heat") { (view: ZealLifterView, v: [String: Double]) in view.heat = v }
            Prop("plates") { (view: ZealLifterView, v: [Double]) in view.plates = v }
            Prop("lineY") { (view: ZealLifterView, v: Double) in view.lineY = v }
            Prop("footY") { (view: ZealLifterView, v: Double) in view.footY = v }
            Prop("bodyScale") { (view: ZealLifterView, v: Double) in view.scale = v }
            Prop("playing") { (view: ZealLifterView, v: Bool) in view.playing = v }
            Prop("still") { (view: ZealLifterView, v: Bool) in view.calm = v }
            OnViewDidUpdateProps { (view: ZealLifterView) in view.propsReady() }
        }

        View(ZealRidgesView.self) {
            Events("onReady", "onFail")
            Prop("weeks") { (view: ZealRidgesView, v: [[RidgeDayRecord]]) in
                view.data.weeks = v.map { $0.map { RidgeDay(effort: Float($0.effort), ahead: $0.ahead) } }
            }
            Prop("todayDone") { (view: ZealRidgesView, v: Bool) in view.data.todayDone = v }
            Prop("lineY") { (view: ZealRidgesView, v: Double) in view.lineY = v }
            Prop("playing") { (view: ZealRidgesView, v: Bool) in view.playing = v }
            Prop("still") { (view: ZealRidgesView, v: Bool) in view.calm = v }
            OnViewDidUpdateProps { (view: ZealRidgesView) in view.propsReady() }
        }

        View(ZealRoadView.self) {
            Events("onReady", "onFail")
            Prop("live") { (view: ZealRoadView, v: Bool) in view.live = v; view.framesPerSecond = v ? 30 : 60 }
            Prop("lineY") { (view: ZealRoadView, v: Double) in view.lineY = v }
            Prop("done") { (view: ZealRoadView, v: Double) in view.done = v }
            Prop("marks") { (view: ZealRoadView, v: [RoadMarkRecord]) in
                view.marks = v.map { RoadMark(at: Float($0.at), title: $0.title, text: $0.text, kind: $0.kind) }
            }
            Prop("route") { (view: ZealRoadView, v: [Double]) in view.route = v }
            Prop("heat") { (view: ZealRoadView, v: [Double]) in view.heat = v }
            Prop("ahead") { (view: ZealRoadView, v: [Double]) in view.ahead = v }
            Prop("left") { (view: ZealRoadView, v: Double) in view.left = v }
            Prop("dark") { (view: ZealRoadView, v: Bool) in view.dark = v }
            Prop("clearTop") { (view: ZealRoadView, v: Double) in view.clearTop = v }
            Prop("clearBottom") { (view: ZealRoadView, v: Double) in view.clearBottom = v }
            Prop("playing") { (view: ZealRoadView, v: Bool) in view.playing = v }
            Prop("still") { (view: ZealRoadView, v: Bool) in view.calm = v }
            OnViewDidUpdateProps { (view: ZealRoadView) in view.propsReady() }
        }
    }
}
