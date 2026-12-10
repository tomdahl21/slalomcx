import { BrowserRouter, Route, Routes } from "react-router";
import { ViewerProvider } from "@/lib/auth";
import { MotionProvider } from "@/lib/motion";
import { PersonaSwitcher } from "@/components/frame/PersonaSwitcher";
import FloorPage from "@/pages/FloorPage";
import NotFound from "@/pages/NotFound";

export default function App() {
  return (
    <ViewerProvider>
      <MotionProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<FloorPage />} />
            <Route path="/people/:slug" element={<FloorPage />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
        <PersonaSwitcher />
      </MotionProvider>
    </ViewerProvider>
  );
}
