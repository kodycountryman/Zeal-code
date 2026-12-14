// A saved workout opens the same drawer as the one after finishing a workout (PostWorkoutSheet,
// in its "past" mode: saved answers, notes and details editable, Delete and Share in the floating bar).
// This component only hands the tapped log over to it.
import { useEffect } from 'react';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';

export default function WorkoutLogDetail() {
  const tracking = useWorkoutTracking();
  const { workoutLogDetailVisible, selectedLog, setWorkoutLogDetailVisible, setSelectedLogId, openFeedbackForLog } = tracking;

  useEffect(() => {
    if (!workoutLogDetailVisible || !selectedLog) return;
    openFeedbackForLog(selectedLog.id);
    setWorkoutLogDetailVisible(false);
    setSelectedLogId(null);
  }, [workoutLogDetailVisible, selectedLog, openFeedbackForLog, setWorkoutLogDetailVisible, setSelectedLogId]);

  return null;
}
