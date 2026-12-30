"use client";

// Voice-over / text-to-speech has been completely disabled across the application.

export function isVoiceMuted(): boolean {
  return true;
}

export function setVoiceMuted(_muted: boolean): void {}

export function stopSpeech(): void {}

export function speakText(_text: string, _rate = 1.0, _pitch = 1.0): void {}

export function getGreetingData(userName: string, _roleTitle?: string) {
  const hour = new Date().getHours();
  const timeOfDay = hour < 12 ? "Morning" : hour < 17 ? "Afternoon" : "Evening";
  const firstName = (userName || "User").split(" ")[0];
  return {
    timeOfDay,
    title: `Good ${timeOfDay.toLowerCase()}, ${firstName}`,
    message: `Welcome back, ${firstName}.`,
    speechText: "",
  };
}

export function getGoodbyeText(userName: string): string {
  const firstName = (userName || "User").split(" ")[0];
  return `Signed out, ${firstName}.`;
}

export function speakNotificationAlert(_title: string): void {}

export function speakClockOutGoodbye(_userName: string): void {}

export function speakPayrollCelebration(): void {}
