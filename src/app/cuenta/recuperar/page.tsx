import type { Metadata } from 'next';
import AccountFrame from '../AccountFrame';
import CustomerForgotForm from './CustomerForgotForm';

export const metadata: Metadata = {
  title: 'Recuperar Contraseña | DISTORTDRAW STUDIO',
  robots: { index: false, follow: false },
};

export default function CustomerForgotPasswordPage() {
  return (
    <AccountFrame
      back="login"
      title="Recuperar contraseña"
      intro="Escribe tu correo. Si tienes una cuenta, recibirás un enlace para cambiar tu contraseña."
    >
      <CustomerForgotForm />
    </AccountFrame>
  );
}
