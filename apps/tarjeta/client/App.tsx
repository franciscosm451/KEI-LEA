import React from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster } from "./components/Toast";
import HomePage from "./pages/HomePage";
import WelcomePage from "./pages/WelcomePage";

export default function App() {
  return (
    <BrowserRouter>
      <div className="min-h-dvh bg-background text-primary">
        <Routes>
          <Route path="/" element={<WelcomePage />} />
          <Route path="/tarjeta" element={<HomePage />} />
        </Routes>
      </div>
      <Toaster position="top-center" />
    </BrowserRouter>
  );
}
