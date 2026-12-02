import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, Pressable, Linking } from 'react-native';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useZealTheme } from '@/context/AppContext';
import { WORKOUT_STYLE_COLORS } from '@/constants/colors';
import Drawer from '@/components/ui/Drawer';
import { GroupedSection, ListRow } from '@/components/drawers/GroupedList';
import InsightsSegments from '@/components/insights/InsightsSegments';
import { drawerNative } from '@/theme/drawer';
import { text } from '@/theme/type';

interface Props {
  visible: boolean;
  onClose: () => void;
  onBack?: () => void;
}

type TabKey = 'faq' | 'reviews' | 'science';

interface FaqItem {
  question: string;
  answer: string;
}

interface ReviewItem {
  stars: number;
  text: string;
  name: string;
}

interface ScienceCard {
  style: string;
  color: string;
  researcher: string;
  description: string;
  benefits: string[];
}

const FAQ_DATA: FaqItem[] = [
  {
    question: 'How does zeal generate my workouts?',
    answer: 'Zeal uses a local workout science engine that builds your session based on your selected style, training split, and target duration. A time-budget model allocates minutes to warm-up, main work, and cool-down. The rest slider adjusts recovery between sets, and equipment filtering ensures only exercises matching your available gear are included. Style-specific rules (e.g., CrossFit metcon structure, Bodybuilding volume targets) shape the final workout.',
  },
  {
    question: 'Can I use zeal without a gym membership?',
    answer: 'Absolutely. Zeal supports bodyweight-only training and home equipment setups. Use the Equipment Selector in Settings to mark what you have available (dumbbells, kettlebells, bands, pull-up bar, etc.) and the engine will only generate exercises you can actually do. Select "Bodyweight" as your equipment profile for zero-equipment workouts.',
  },
  {
    question: 'How does the streak system work?',
    answer: 'Your streak starts at 1 on your first app open. Complete at least one workout per day to keep it growing. You have a 3-day grace period before your streak resets, so missing a day or two won\'t break it. The streak counter updates after each completed and saved workout.',
  },
  {
    question: 'Can I switch workout styles?',
    answer: 'Yes, you can switch styles anytime through the Modify Workout button on the Workout tab or through Settings. When you change styles, zeal automatically regenerates your workout to match the new style\'s programming rules, rep ranges, and exercise selection.',
  },
  {
    question: 'What fitness level should I choose?',
    answer: 'Beginner: Less than 1 year of consistent training. Simpler exercises, lower volume, more guidance. Intermediate: 1-3 years of experience. Moderate complexity and loading. Advanced: 3+ years. Higher volume, complex movements, heavier relative loading. Your level affects exercise selection, set/rep schemes, and progressive overload suggestions.',
  },
  {
    question: 'Is my data private and secure?',
    answer: 'All your workout data, preferences, and progress are stored locally on your device. No account is required to use zeal. Nothing is sent to external servers. Your training history, personal records, and settings never leave your phone.',
  },
  {
    question: 'How does the feedback system improve my workouts?',
    answer: 'After each workout, your star rating affects your training score multiplier (1 star = 0.8x, 5 stars = 1.4x). Liked exercises are prioritized in future generation, while disliked exercises are deprioritized. Your RPE (Rate of Perceived Exertion) is tracked over time to help gauge intensity trends across sessions.',
  },
  {
    question: 'Can I swap exercises I don\'t like or don\'t have equipment for?',
    answer: 'Yes. Every exercise has a swap icon that lets you replace it with an alternative targeting the same muscle group. You can also dislike exercises in the Exercise Catalog to permanently exclude them from future workouts. The equipment filter automatically removes exercises requiring gear you don\'t have.',
  },
];

const REVIEWS_DATA: ReviewItem[] = [
  {
    stars: 5,
    text: 'Finally an app that generates workouts that actually feel like they were programmed by someone who knows what they\'re doing. The WODs are creative and the scaling is spot on.',
    name: 'Sarah M.',
  },
  {
    stars: 5,
    text: 'The RPE-based loading is dialed in. It\'s the first app I\'ve used that actually understands powerlifting \u2014 not just do 3 sets of squats. The competition lift structure is exactly what I needed.',
    name: 'James R.',
  },
  {
    stars: 5,
    text: 'I\'ve tried dozens of fitness apps. zeal is the only one that programs Pilates with real intention \u2014 spiral stabilization, breathing cues, progressive difficulty. It feels like a real instructor wrote it.',
    name: 'Priya L.',
  },
  {
    stars: 5,
    text: 'Training for my first Hyrox race and the race simulations are incredible. Sled pushes, farmer carries, ski erg intervals \u2014 all structured with real conditioning periodization. No other app does this.',
    name: 'Marcus D.',
  },
];

const SCIENCE_DATA: ScienceCard[] = [
  {
    style: 'Strength',
    color: WORKOUT_STYLE_COLORS['Strength'],
    researcher: 'Mark Rippetoe & NSCA-CSCS Framework',
    description: 'Built on Starting Strength principles and NSCA periodization science. Compound barbell movements with progressive overload form the foundation. Research consistently shows multi-joint strength training produces superior gains in force production and structural health.',
    benefits: ['Proven compound-lift focused programming', 'Builds functional strength in everyday life', 'Reduces injury risk across all sports'],
  },
  {
    style: 'Bodybuilding',
    color: WORKOUT_STYLE_COLORS['Bodybuilding'],
    researcher: 'Boris Sheiko, Westside Barbell & Juggernaut Method',
    description: 'Hypertrophy programming rooted in evidence-based volume landmarks, the conjugate method, and Chad Wesley Buffers\' auto-regulation refinements. Focused on creating the squat, bench press, and deadlift through periodized volume accumulation.',
    benefits: ['Maximizes force output development', 'Superior nervous system adaptation efficiency', 'Peak strength regression under pressure', 'World-class powerlifting science'],
  },
  {
    style: 'CrossFit',
    color: WORKOUT_STYLE_COLORS['CrossFit'],
    researcher: 'Greg Glassman & CrossFit Methodology',
    description: 'Constantly varied functional movements at high intensity. CrossFit\'s GPP (General Physical Preparedness) model ensures you develop capacity across all 10 general physical skills \u2014 from stamina and strength to agility and accuracy.',
    benefits: ['Broad athletic capacity', 'Community and competition drive', 'Metabolic conditioning', 'Movement skill development'],
  },
  {
    style: 'Hyrox',
    color: WORKOUT_STYLE_COLORS['Hyrox'],
    researcher: 'Official Hyrox Race Format & Functional Fitness Research',
    description: 'Structured around the official Hyrox race format: 8 \u00D7 8km runs + functional stations. Training follows the top Hyrox athletes\' approaches \u2014 building both aerobic capacity and functional strength endurance simultaneously.',
    benefits: ['Race-specific preparation', 'Combines running and functional fitness', 'Rapidly growing global sport', 'Tests true all-around fitness'],
  },
  {
    style: 'HIIT',
    color: WORKOUT_STYLE_COLORS['HIIT'],
    researcher: 'Izumi Tabata, Martin Gibala & Norwegian Protocol',
    description: 'Tabata\'s original research showed 8x20s all-out intervals produce both aerobic and anaerobic adaptations. Gibala\'s sprint interval protocols and the Norwegian 4x4 Method are the gold standard for time-efficient cardiovascular adaptation.',
    benefits: ['EPOC \u2014 calories burned for hours post-workout', 'VO2 max improvements', 'Insulin sensitivity', 'Time-efficient training'],
  },
  {
    style: 'Mobility',
    color: WORKOUT_STYLE_COLORS['Mobility'],
    researcher: 'Andreo Spina (FRC) & Kelly Starrett (MobilityWOD)',
    description: 'Functional Range Conditioning (FRC) by Spina uses CARs (controlled articular rotations), PAILs, and RAILs to increase active joint range of motion \u2014 not just passive flexibility. Starrett\'s approach integrates mobility into movement quality and pain reduction.',
    benefits: ['Injury prevention', 'Active joint health and longevity', 'Improved movement quality', 'Reduced pain and tension'],
  },
  {
    style: 'Pilates',
    color: WORKOUT_STYLE_COLORS['Pilates'],
    researcher: 'Joseph Pilates (Classical) & Brent Anderson (Contemporary Research)',
    description: 'Joseph Pilates\' classical method emphasized breath, core control, and movement precision. Contemporary research by Brent Anderson and the Polestar Institute has validated Pilates for spinal stability, postural correction, and deep core recruitment in clinical and athletic populations.',
    benefits: ['Deep core activation and control', 'Postural alignment', 'Injury rehabilitation', 'Mind-muscle connection'],
  },
];

const TABS: { key: TabKey; label: string }[] = [
  { key: 'faq', label: 'FAQ' },
  { key: 'reviews', label: 'Reviews' },
  { key: 'science', label: 'Our Science' },
];

function Stars({ count, size = 14 }: { count: number; size?: number }) {
  return (
    <View style={styles.starsRow}>
      {Array.from({ length: 5 }, (_, i) => (
        <PlatformIcon
          key={i}
          name="star"
          size={size}
          color="#f59e0b"
          fill={i < count ? '#f59e0b' : 'transparent'}
          strokeWidth={i < count ? 0 : 1.5}
        />
      ))}
    </View>
  );
}

export default function HelpFaqDrawer({ visible, onClose }: Props) {
  const { colors } = useZealTheme();

  const [activeTab, setActiveTab] = useState<TabKey>('faq');
  const [expandedFaq, setExpandedFaq] = useState<number | null>(null);

  const handleFaqToggle = useCallback((index: number) => {
    setExpandedFaq(prev => (prev === index ? null : index));
  }, []);

  return (
    <Drawer
      visible={visible}
      onClose={onClose}
      title="Help and FAQ"
      headerExtra={<InsightsSegments items={TABS} value={activeTab} onChange={setActiveTab} testIDPrefix="help-tab" />}
      scrollResetKey={activeTab}
      stackBehavior="push"
      groupedBackground
      expand
    >
      {activeTab === 'faq' && (
        <>
          <GroupedSection>
            {FAQ_DATA.map((item, index) => {
              const isOpen = expandedFaq === index;
              return (
                <View key={item.question}>
                  <Pressable
                    style={styles.faqQuestion}
                    onPress={() => handleFaqToggle(index)}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: isOpen }}
                    testID={`faq-item-${index}`}
                  >
                    <View style={styles.faqQuestionWrap}>
                      <Text style={[styles.faqQuestionText, { color: colors.text }]}>{item.question}</Text>
                    </View>
                    <PlatformIcon name={isOpen ? 'chevron-up' : 'chevron-down'} size={13} color={colors.textMuted} strokeWidth={2.6} />
                  </Pressable>
                  {isOpen && (
                    <Text style={[styles.faqAnswer, { color: colors.textSecondary }]}>{item.answer}</Text>
                  )}
                </View>
              );
            })}
          </GroupedSection>

          <GroupedSection footer="Have feedback? We'd love to hear it.">
            <ListRow
              label="Email support"
              chevron
              onPress={() => Linking.openURL('mailto:support@zealplus.app')}
              testID="feedback-link"
            />
          </GroupedSection>
        </>
      )}

      {activeTab === 'reviews' && (
        <>
          <GroupedSection footer="Based on active athlete feedback">
            <View style={styles.ratingHeader}>
              <Text style={[styles.ratingBigNumber, { color: colors.text }]}>4.8</Text>
              <Text style={[styles.cardTitle, { color: colors.textSecondary }]}>Athlete Approved</Text>
              <Stars count={5} size={18} />
            </View>
          </GroupedSection>

          {REVIEWS_DATA.map((review) => (
            <GroupedSection key={review.name}>
              <View style={styles.card}>
                <Stars count={review.stars} />
                <Text style={[styles.body, { color: colors.textSecondary }]}>"{review.text}"</Text>
                <Text style={[styles.cardTitle, { color: colors.text }]}>{review.name}</Text>
              </View>
            </GroupedSection>
          ))}
        </>
      )}

      {activeTab === 'science' && (
        <>
          <Text style={[styles.intro, { color: colors.textSecondary }]}>
            Every workout style in zeal is built on the methods of world-leading coaches, researchers, and competitive athletes. We don't make up generic routines — we program like the best do.
          </Text>

          {SCIENCE_DATA.map((card) => (
            <GroupedSection key={card.style} title={card.style}>
              <View style={styles.card}>
                <View style={[styles.dot, { backgroundColor: card.color }]} />
                <Text style={[styles.cardTitle, { color: colors.text }]}>{card.researcher}</Text>
                <Text style={[styles.body, { color: colors.textSecondary }]}>{card.description}</Text>
                <View style={styles.benefits}>
                  {card.benefits.map((benefit) => (
                    <View key={benefit} style={styles.benefitRow}>
                      <PlatformIcon name="check" size={13} color={card.color} strokeWidth={3} />
                      <Text style={[styles.benefitText, { color: colors.textSecondary }]}>{benefit}</Text>
                    </View>
                  ))}
                </View>
              </View>
            </GroupedSection>
          ))}
        </>
      )}
    </Drawer>
  );
}

const styles = StyleSheet.create({
  faqQuestion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: drawerNative.rowMinHeight,
    paddingHorizontal: drawerNative.rowPaddingH,
    paddingVertical: 14,
  },
  // The spare width keeps a line from ending exactly at the edge, where iOS didn't draw the next one.
  faqQuestionWrap: { flex: 1, paddingRight: 16 },
  faqQuestionText: { ...text.body },
  faqAnswer: { ...text.subhead, paddingHorizontal: drawerNative.rowPaddingH, paddingBottom: 16 },
  starsRow: { flexDirection: 'row', gap: 3 },
  ratingHeader: { alignItems: 'center', paddingVertical: 20, gap: 6 },
  ratingBigNumber: { ...text.bigNumber },
  card: { paddingHorizontal: drawerNative.rowPaddingH, paddingVertical: 16, gap: 10 },
  cardTitle: { ...text.headline },
  body: { ...text.subhead },
  intro: { ...text.subhead, marginHorizontal: drawerNative.rowPaddingH, marginBottom: drawerNative.sectionGap },
  dot: { width: 28, height: 4, borderRadius: 2 },
  benefits: { gap: 8 },
  benefitRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  benefitText: { ...text.footnote, flex: 1 },
});
