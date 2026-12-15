import React, { useEffect, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } } });
import { BrowserRouter, Route, Routes, useNavigate } from "react-router-dom";
import { Toaster } from "./components/Toast";
import { getCurrentUser } from "../../shared/auth-client";
import HomePage from "./pages/HomePage";
import WelcomePage from "./pages/WelcomePage";
import AccountPage from "./pages/AccountPage";

function LandingPage() {
	const navigate = useNavigate();
	const [checkingSession, setCheckingSession] = useState(true);

	useEffect(() => {
		let active = true;
		getCurrentUser()
			.then((user) => {
				if (active && user) navigate("/tarjeta", { replace: true });
			})
			.catch(() => {
				// If the session is missing or expired, show the public welcome page.
			})
			.finally(() => {
				if (active) setCheckingSession(false);
			});
		return () => { active = false; };
	}, [navigate]);

	if (checkingSession) {
		return (
			<main className="flex min-h-dvh items-center justify-center bg-background text-primary">
				<p className="font-serif text-sm tracking-widest">KEIKEN Kado…</p>
			</main>
		);
	}

	return <WelcomePage />;
}

export default function App() {
	return (
		<QueryClientProvider client={queryClient}>
		<BrowserRouter>
			<div className="min-h-dvh bg-background text-primary">
				<Routes>
					<Route path="/" element={<LandingPage />} />
					<Route path="/cuenta" element={<AccountPage />} />
					<Route path="/tarjeta" element={<HomePage />} />
				</Routes>
			</div>
			<Toaster position="top-center" />
		</BrowserRouter>
		</QueryClientProvider>
	);
}
