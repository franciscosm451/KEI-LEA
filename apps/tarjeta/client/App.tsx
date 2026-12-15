import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } } });
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster } from "./components/Toast";
import HomePage from "./pages/HomePage";
import WelcomePage from "./pages/WelcomePage";
import AccountPage from "./pages/AccountPage";

export default function App() {
	return (
		<QueryClientProvider client={queryClient}>
		<BrowserRouter>
			<div className="min-h-dvh bg-background text-primary">
				<Routes>
					<Route path="/" element={<WelcomePage />} />
					<Route path="/cuenta" element={<AccountPage />} />
					<Route path="/tarjeta" element={<HomePage />} />
				</Routes>
			</div>
			<Toaster position="top-center" />
		</BrowserRouter>
		</QueryClientProvider>
	);
}
