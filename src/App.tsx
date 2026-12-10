import { BrowserRouter, Route, Routes } from "react-router";
import { ViewerProvider } from "@/lib/auth";
import { MotionProvider } from "@/lib/motion";
import { AccountBar } from "@/components/frame/PersonaSwitcher";
import { PasswordGate, SignInPage, WelcomePage } from "@/pages/Account";
import FloorPage from "@/pages/FloorPage";
import InvitePage from "@/pages/Invite";
import NotFound from "@/pages/NotFound";

export default function App() {
  return (
    <ViewerProvider>
      <MotionProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<FloorPage />} />
            <Route path="/people/:slug" element={<FloorPage />} />
            <Route path="/sign-in" element={<SignInPage />} />
            <Route path="/welcome" element={<WelcomePage />} />
            <Route path="/invite" element={<InvitePage />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
          <PasswordGate />
          <AccountBar />
        </BrowserRouter>
      </MotionProvider>
    </ViewerProvider>
  );
}
