import type { Metadata } from 'next';
import { ToastProvider } from '@/hooks/useToast';
import { AuthProvider } from '@/hooks/useAuth';
import '@/styles/globals.scss';

export const metadata: Metadata = {
  title: 'AssessPro — Online Examination & Assessment Platform',
  description: 'Secure, dynamic online MCQ examination and assessment platform.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AuthProvider>
          <ToastProvider>{children}</ToastProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
