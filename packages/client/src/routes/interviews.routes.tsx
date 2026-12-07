import { lazyWithRetry } from "@/lib/lazyWithRetry";
import { Route } from "react-router-dom";

const InterviewListPage = lazyWithRetry(() =>
  import("@/pages/interviews/InterviewListPage").then((m) => ({ default: m.InterviewListPage })),
);
const InterviewEditPage = lazyWithRetry(() =>
  import("@/pages/interviews/InterviewEditPage").then((m) => ({ default: m.InterviewEditPage })),
);
const InterviewDetailPage = lazyWithRetry(() =>
  import("@/pages/interviews/InterviewDetailPage").then((m) => ({ default: m.InterviewDetailPage })),
);
const InterviewSchedulePage = lazyWithRetry(() =>
  import("@/pages/interviews/InterviewSchedulePage").then((m) => ({ default: m.InterviewSchedulePage })),
);
const InterviewFeedbackPage = lazyWithRetry(() =>
  import("@/pages/interviews/InterviewFeedbackPage").then((m) => ({ default: m.InterviewFeedbackPage })),
);
const InterviewRoomPage = lazyWithRetry(() =>
  import("@/pages/interviews/InterviewRoomPage").then((m) => ({ default: m.InterviewRoomPage })),
);

export const panelistInterviewRoutes = (
  <>
    <Route path="/interviews" element={<InterviewListPage />} />
    <Route path="/interviews/schedule" element={<InterviewSchedulePage />} />
    <Route path="/interviews/:id" element={<InterviewDetailPage />} />
    <Route path="/interviews/:id/feedback" element={<InterviewFeedbackPage />} />
    <Route path="/interviews/:id/room" element={<InterviewRoomPage />} />
  </>
);

export const adminInterviewRoutes = <Route path="/interviews/:id/edit" element={<InterviewEditPage />} />;
