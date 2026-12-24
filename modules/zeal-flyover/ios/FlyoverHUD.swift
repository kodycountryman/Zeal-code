import UIKit

// ─────────────────────────────────────────────────────────────────
// The words and numbers over the scene. The same view sits on screen and is
// drawn into every frame of the saved video, so both always match.
// ─────────────────────────────────────────────────────────────────

enum FlyoverFont {
    // Loaded by the app at launch; the system font stands in if a name is missing.
    private static func outfit(_ names: [String], _ size: CGFloat, _ weight: UIFont.Weight) -> UIFont {
        let key = "\(names[0]) \(size)" as NSString
        if let made = made.object(forKey: key) { return made }
        let font = names.lazy.compactMap { UIFont(name: $0, size: size) }.first.map(tabular) ?? .monospacedDigitSystemFont(ofSize: size, weight: weight)
        made.setObject(font, forKey: key)
        return font
    }
    /// Asked for on every frame, so each is made once.
    private static let made = NSCache<NSString, UIFont>()
    /// Digits of one width, so running counters do not shake.
    private static func tabular(_ font: UIFont) -> UIFont {
        let descriptor = font.fontDescriptor.addingAttributes([.featureSettings: [[UIFontDescriptor.FeatureKey.type: kNumberSpacingType, UIFontDescriptor.FeatureKey.selector: kMonospacedNumbersSelector]]])
        return UIFont(descriptor: descriptor, size: font.pointSize)
    }
    static func heavy(_ s: CGFloat) -> UIFont { outfit(["Outfit_800ExtraBold", "Outfit-ExtraBold"], s, .heavy) }
    static func semibold(_ s: CGFloat) -> UIFont { outfit(["Outfit_600SemiBold", "Outfit-SemiBold"], s, .semibold) }
    static func medium(_ s: CGFloat) -> UIFont { outfit(["Outfit_500Medium", "Outfit-Medium"], s, .medium) }
}

final class FlyoverHUDView: UIView {
    /// Space kept clear for the phone's own bars and the player's buttons.
    var insets = UIEdgeInsets(top: 54, left: 28, bottom: 48, right: 28) { didSet { setNeedsLayout() } }
    var showsStats = true { didSet { statsLayer.isHidden = !showsStats } }

    private let path: FlyoverPath
    private let shadeTop = CAGradientLayer(), shadeBottom = CAGradientLayer()
    private let titleLabel = UILabel(), dateLabel = UILabel()
    private let statsLayer = UIView()
    private let distance = UILabel(), time = UILabel(), timeName = UILabel(), pace = UILabel(), paceName = UILabel()
    private let badge = UILabel()
    private var finals: [(UILabel, UILabel)] = []
    private let mark = UILabel(), credit = UILabel()
    /// Slow to fast, with a tick for right now.
    private let scale = CAGradientLayer(), tick = CALayer(), slow = UILabel(), fast = UILabel()
    private var now: Float = 0
    /// Where the second number starts: further right on runs over an hour, whose time is longer.
    private var second: CGFloat = 0

    init(path: FlyoverPath) {
        self.path = path
        super.init(frame: .zero)
        isUserInteractionEnabled = false
        backgroundColor = .clear
        isOpaque = false
        let clear = UIColor.black.withAlphaComponent(0).cgColor
        shadeTop.colors = [UIColor.black.withAlphaComponent(0.55).cgColor, clear]
        shadeBottom.colors = [clear, UIColor.black.withAlphaComponent(0.5).cgColor, UIColor.black.withAlphaComponent(0.8).cgColor]
        for shade in [shadeTop, shadeBottom] {
            shade.actions = ["bounds": NSNull(), "position": NSNull(), "opacity": NSNull()]
            layer.addSublayer(shade)
        }
        titleLabel.text = path.script.title
        dateLabel.text = path.script.date
        timeName.text = "Time"
        paceName.text = path.script.metric ? "Pace /km" : "Pace /mi"
        badge.text = path.script.badge
        badge.textColor = UIColor(flyoverHex: "#ffd25e")
        let word = NSMutableAttributedString(string: "zeal", attributes: [.foregroundColor: UIColor.white])
        word.append(NSAttributedString(string: "+", attributes: [.foregroundColor: UIColor(flyoverHex: path.script.brand)]))
        mark.attributedText = word
        credit.text = "\u{F8FF} Maps"
        for label in [titleLabel, distance, time, pace] { label.textColor = .white }
        for label in [dateLabel, timeName, paceName] { label.textColor = UIColor.white.withAlphaComponent(0.7) }
        credit.textColor = UIColor.white.withAlphaComponent(0.55)
        slow.text = "slow"
        fast.text = "fast"
        for label in [slow, fast] { label.textColor = UIColor.white.withAlphaComponent(0.7) }
        scale.colors = path.script.palette.map { UIColor(flyoverHex: $0).cgColor }
        scale.startPoint = CGPoint(x: 0, y: 0.5)
        scale.endPoint = CGPoint(x: 1, y: 0.5)
        tick.backgroundColor = UIColor.white.cgColor
        addSubview(statsLayer)
        statsLayer.layer.addSublayer(scale)
        statsLayer.layer.addSublayer(tick)
        for label in [slow, fast] { statsLayer.addSubview(label) }
        for label in [distance, time, timeName, pace, paceName, badge] { statsLayer.addSubview(label) }
        for stat in path.script.stats {
            let value = UILabel(), name = UILabel()
            value.text = stat.value
            value.textColor = .white
            name.text = stat.label
            name.textColor = UIColor.white.withAlphaComponent(0.7)
            statsLayer.addSubview(value)
            statsLayer.addSubview(name)
            finals.append((value, name))
        }
        for label in [titleLabel, dateLabel, mark, credit] { addSubview(label) }
    }
    required init?(coder: NSCoder) { fatalError("not used") }

    private var unit: CGFloat { bounds.width / 360 }

    override func layoutSubviews() {
        super.layoutSubviews()
        let u = unit
        titleLabel.font = FlyoverFont.heavy(34 * u)
        dateLabel.font = FlyoverFont.medium(16 * u)
        time.font = FlyoverFont.heavy(26 * u)
        pace.font = FlyoverFont.heavy(26 * u)
        for l in [slow, fast] { l.font = FlyoverFont.medium(11 * u) }
        for l in [timeName, paceName] { l.font = FlyoverFont.medium(12 * u) }
        for (v, n) in finals { v.font = FlyoverFont.heavy(26 * u); n.font = FlyoverFont.medium(12 * u) }
        badge.font = FlyoverFont.semibold(15 * u)
        mark.font = FlyoverFont.heavy(22 * u)
        credit.font = .systemFont(ofSize: 9 * u, weight: .medium)
        shadeTop.frame = CGRect(x: 0, y: 0, width: bounds.width, height: insets.top + 110 * u)
        let low = insets.bottom + 230 * u
        shadeBottom.frame = CGRect(x: 0, y: bounds.height - low, width: bounds.width, height: low)
        statsLayer.frame = bounds
        let longest = Self.clock(path.script.durationSeconds).map { $0.isNumber ? "0" : String($0) }.joined()
        second = max(92 * u, (longest as NSString).size(withAttributes: [.font: FlyoverFont.heavy(26 * u)]).width + 16 * u)
        update(now)
    }

    private static func clock(_ seconds: Double) -> String {
        let s = max(0, Int(seconds.rounded())), h = s / 3600, m = (s % 3600) / 60
        return h > 0 ? String(format: "%d:%02d:%02d", h, m, s % 60) : String(format: "%d:%02d", m, s % 60)
    }

    private func place(_ label: UILabel, _ x: CGFloat, _ y: CGFloat) {
        label.sizeToFit()
        label.frame.origin = CGPoint(x: x, y: y)
    }

    func update(_ t: Float) {
        now = t
        guard bounds.width > 0 else { return }
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        defer { CATransaction.commit() }
        let u = unit, left = insets.left, floor = bounds.height - insets.bottom
        let unitMeters = path.script.metric ? 1000.0 : 1609.344

        // Title: large on the opening shot, then out of the way.
        let title = CGFloat(smoothf(0.1, 0.7, t) * (1 - smoothf(path.intro * 0.8, path.intro + 0.4, t)))
        let ending = CGFloat(smoothf(path.chaseEnd + 0.7, path.chaseEnd + 1.7, t))
        place(titleLabel, left, insets.top + 20 * u + (1 - title) * 8 * u)
        place(dateLabel, left, insets.top + (1 - title) * 8 * u)
        titleLabel.alpha = max(title, ending)
        dateLabel.alpha = max(title, ending)

        mark.sizeToFit()
        mark.frame.origin = CGPoint(x: bounds.width - insets.right - mark.bounds.width, y: insets.top - 5 * u)
        credit.sizeToFit()
        credit.frame.origin = CGPoint(x: bounds.width - insets.right - credit.bounds.width, y: floor + 3 * u)

        let live = CGFloat(smoothf(path.intro * 0.75, path.intro + 0.2, t))
        let n = path.numbers(path.head(t))
        // The closing number is the whole run, even when the shared video leaves out its ends.
        let done = Double(smoothf(path.chaseEnd, path.chaseEnd + 1.2, t))
        let meters = n.d + (path.script.distanceMeters - n.d) * done
        let big = 62 * u * (1 + 0.32 * ending)
        let text = NSMutableAttributedString(string: String(format: "%.2f", meters / unitMeters), attributes: [.font: FlyoverFont.heavy(big), .kern: -big * 0.035])
        text.append(NSAttributedString(string: path.script.metric ? " km" : " mi", attributes: [.font: FlyoverFont.semibold(21 * u), .foregroundColor: UIColor.white.withAlphaComponent(0.7)]))
        distance.attributedText = text
        distance.sizeToFit()
        let row = floor - 48 * u
        distance.frame.origin = CGPoint(x: left - 2 * u, y: row - distance.bounds.height + 4 * u)
        distance.alpha = live
        badge.sizeToFit()
        badge.frame.origin = CGPoint(x: left, y: distance.frame.minY - badge.bounds.height + 6 * u)
        badge.alpha = ending

        time.text = Self.clock(n.t.rounded(.down))
        pace.text = Self.clock(n.pace * unitMeters)
        let column = 92 * u
        for (value, name, x) in [(time, timeName, left), (pace, paceName, left + second)] {
            place(value, x, row)
            place(name, x, row + 31 * u)
            value.alpha = live * max(0, 1 - ending * 2.5)       // gone before the totals come in
            name.alpha = value.alpha
        }
        // Pace color key, bottom right.
        let wide = 76 * u, thick = 5 * u, x0 = bounds.width - insets.right - wide, y0 = row + 15 * u
        scale.frame = CGRect(x: x0, y: y0, width: wide, height: thick)
        scale.cornerRadius = thick / 2
        let heat = CGFloat(path.heat(path.head(t)))
        tick.frame = CGRect(x: x0 + (wide - 3 * u) * heat, y: y0 - 4 * u, width: 3 * u, height: thick + 8 * u)
        tick.cornerRadius = 1.5 * u
        place(slow, x0, row + 31 * u)
        fast.sizeToFit()
        fast.frame.origin = CGPoint(x: x0 + wide - fast.bounds.width, y: row + 31 * u)
        for l in [scale, tick, slow.layer, fast.layer] { l.opacity = Float(live) * (1 - smoothf(path.chaseEnd + 0.1, path.chaseEnd + 0.6, t)) }

        for (i, pair) in finals.enumerated() {
            let x = i == 0 ? left : left + second + CGFloat(i - 1) * column
            place(pair.0, x, row)
            place(pair.1, x, row + 31 * u)
            pair.0.alpha = max(0, ending * 2 - 1)
            pair.1.alpha = pair.0.alpha
        }
        shadeBottom.opacity = Float(max(live, 0.25) * (showsStats ? 1 : 0.4))
    }
}
