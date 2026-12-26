import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { LoginScreen } from '../components/auth/LoginScreen';
import { PendingApprovalScreen } from '../components/auth/PendingApprovalScreen';
import { ResetPasswordScreen } from '../components/auth/ResetPasswordScreen';
import { TeamApprovalSection } from '../components/settings/TeamApprovalSection';
import * as syncService from '../services/syncService';
import type { StoreMemberProfile } from '../types/inventory';

describe('Auth & Super Admin approval UI', () => {
  it('supports LoginScreen sign-up tab, validation, Google sign-in, and forgot password flow', async () => {
    const onSignIn = vi.fn().mockResolvedValue({ ok: true });
    const onSignUp = vi
      .fn()
      .mockResolvedValue({ ok: true, needsEmailConfirmation: true });
    const onGoogleSignIn = vi.fn().mockResolvedValue({ ok: true });
    const onForgotPassword = vi.fn().mockResolvedValue({ ok: true });

    render(
      <LoginScreen
        onSignIn={onSignIn}
        onSignUp={onSignUp}
        onGoogleSignIn={onGoogleSignIn}
        onForgotPassword={onForgotPassword}
        storeCode="TEKNOSA-SAMSUNG-01"
      />
    );

    // Google butonu çalışır
    fireEvent.click(screen.getByRole('button', { name: /Google ile Devam Et/i }));
    await waitFor(() => {
      expect(onGoogleSignIn).toHaveBeenCalledTimes(1);
    });
    // OAuth yönlendirmesinden geri dönüş (bfcache pageshow) sonrası yüklenme durumu sıfırlanır
    window.dispatchEvent(new Event('pageshow'));
    await waitFor(() => {
      expect(screen.getByRole('tab', { name: 'Kayıt Ol' })).not.toBeDisabled();
    });

    // Kayıt Ol sekmesine geç
    fireEvent.click(screen.getByRole('tab', { name: 'Kayıt Ol' }));
    fireEvent.change(screen.getByLabelText('Ad Soyad'), {
      target: { value: 'Örnek Danışman' },
    });
    fireEvent.change(screen.getByLabelText('E-posta Adresi'), {
      target: { value: 'eski.danisman@teknosa.app' },
    });
    fireEvent.change(screen.getByLabelText('Şifre'), {
      target: { value: 'Guclu123!' },
    });
    fireEvent.change(screen.getByLabelText('Şifre (Tekrar)'), {
      target: { value: 'Guclu123!' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Başvuru Oluştur' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /gerçek bir e-posta adresi/i
    );
    expect(onSignUp).not.toHaveBeenCalled();

    // Gerçek e-posta ile başvur
    fireEvent.change(screen.getByLabelText('E-posta Adresi'), {
      target: { value: 'danisman@example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Başvuru Oluştur' }));

    await waitFor(() => {
      expect(onSignUp).toHaveBeenCalledWith(
        'Örnek Danışman',
        'danisman@example.com',
        'Guclu123!'
      );
    });
    expect(await screen.findByRole('status')).toHaveTextContent(/süper admin onayınızla/i);

    // Giriş Yap -> Şifremi Unuttum
    fireEvent.click(screen.getByRole('tab', { name: 'Giriş Yap' }));
    fireEvent.click(screen.getByRole('button', { name: 'Şifremi Unuttum' }));
    fireEvent.change(screen.getByLabelText('E-posta Adresi'), {
      target: { value: 'danisman@example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Sıfırlama Bağlantısı Gönder' }));

    await waitFor(() => {
      expect(onForgotPassword).toHaveBeenCalledWith('danisman@example.com');
    });
    expect(await screen.findByRole('status')).toHaveTextContent(/sıfırlama bağlantısı/i);
  });

  it('renders PendingApprovalScreen statuses and wires refresh/sign-out', async () => {
    const onRefresh = vi.fn().mockResolvedValue(undefined);
    const onSignOut = vi.fn().mockResolvedValue(undefined);

    const { rerender } = render(
      <PendingApprovalScreen
        status="pending"
        email="yeni@gmail.com"
        fullName="Yeni Danışman"
        storeCode="TEKNOSA-SAMSUNG-01"
        onRefresh={onRefresh}
        onSignOut={onSignOut}
      />
    );

    expect(screen.getByText('Onay Bekleniyor')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Durumu Yenile/i }));
    await waitFor(() => expect(onRefresh).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole('button', { name: /Çıkış Yap/i }));
    await waitFor(() => expect(onSignOut).toHaveBeenCalledTimes(1));

    rerender(
      <PendingApprovalScreen
        status="rejected"
        email="yeni@gmail.com"
        onRefresh={onRefresh}
        onSignOut={onSignOut}
      />
    );
    expect(screen.getByText('Başvuru Reddedildi')).toBeInTheDocument();

    rerender(
      <PendingApprovalScreen
        status="disabled"
        email="yeni@gmail.com"
        onRefresh={onRefresh}
        onSignOut={onSignOut}
      />
    );
    expect(screen.getByText('Hesap Pasife Alındı')).toBeInTheDocument();
  });

  it('validates password match on ResetPasswordScreen before submitting', async () => {
    const onSubmit = vi.fn().mockResolvedValue({ ok: true });
    render(<ResetPasswordScreen email="user@gmail.com" onSubmit={onSubmit} />);

    fireEvent.change(screen.getByLabelText('Yeni Şifre'), {
      target: { value: 'Secret123' },
    });
    fireEvent.change(screen.getByLabelText('Yeni Şifre (Tekrar)'), {
      target: { value: 'Different123' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Yeni Şifreyi Kaydet' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/eşleşmiyor/i);
    expect(onSubmit).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Yeni Şifre (Tekrar)'), {
      target: { value: 'Secret123' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Yeni Şifreyi Kaydet' }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith('Secret123');
    });
  });

  it('renders TeamApprovalSection with pending quick-pick mapping, legacy pills, and self-lockout guard', async () => {
    const members: StoreMemberProfile[] = [
      {
        userId: 'admin-1',
        email: 'admin@example.com',
        fullName: 'Yönetici',
        staffName: 'Yönetici',
        storeCode: 'TEKNOSA-SAMSUNG-01',
        role: 'super_admin',
        status: 'approved',
        authProvider: 'google',
        createdAt: '2026-12-21T01:00:00Z',
        updatedAt: '2026-12-21T01:00:00Z',
      },
      {
        userId: 'legacy-member',
        email: 'eski.uye@teknosa.app',
        staffName: 'Danışman 1',
        storeCode: 'TEKNOSA-SAMSUNG-01',
        role: 'member',
        status: 'approved',
        authProvider: 'email',
        createdAt: '2026-11-28T01:00:00Z',
        updatedAt: '2026-11-28T01:00:00Z',
      },
      {
        userId: 'pending-1',
        email: 'yeni.uye@example.com',
        fullName: 'Yeni Üye',
        storeCode: 'TEKNOSA-SAMSUNG-01',
        role: 'member',
        status: 'pending',
        authProvider: 'google',
        createdAt: '2026-12-21T02:00:00Z',
        updatedAt: '2026-12-21T02:00:00Z',
      },
    ];

    const onRefresh = vi.fn().mockResolvedValue(undefined);
    const onUpdateMember = vi.fn().mockResolvedValue({ ok: true });

    render(
      <TeamApprovalSection
        members={members}
        currentUserId="admin-1"
        loading={false}
        onRefresh={onRefresh}
        onUpdateMember={onUpdateMember}
      />
    );

    expect(screen.getByText('Eski hesap')).toBeInTheDocument();
    expect(screen.getByText('Süper Admin')).toBeInTheDocument();
    expect(screen.getByText('Sen')).toBeInTheDocument();

    // Kendi hesabında "Pasife Al" butonu bulunmamalı (yalnızca legacy-member için 1 tane)
    expect(screen.getAllByRole('button', { name: 'Pasife Al' })).toHaveLength(1);

    // Bekleyen başvuruyu "Sefa" hızlı seçimiyle onayla
    fireEvent.click(screen.getByRole('button', { name: 'Sefa' }));
    fireEvent.click(screen.getByRole('button', { name: 'Onayla' }));

    await waitFor(() => {
      expect(onUpdateMember).toHaveBeenCalledWith({
        targetUserId: 'pending-1',
        status: 'approved',
        staffName: 'Sefa',
      });
    });
    expect(await screen.findByRole('status')).toHaveTextContent(
      'yeni.uye@example.com onaylandı (Sefa).'
    );
  });

  it('does not hardcode personal admin emails and keeps short-name login normalization working', () => {
    expect('SUPER_ADMIN_EMAIL' in syncService).toBe(false);
    expect(syncService.normalizeLoginEmail('danisman')).toBe('danisman@teknosa.app');
    expect(syncService.normalizeLoginEmail('user@example.com')).toBe('user@example.com');
    expect(syncService.resolveStaffNameFromEmail('sefa@example.com', ['Sefa', 'Gül'])).toBe('Sefa');
    expect(syncService.resolveStaffNameFromEmail('gul@example.com', ['Sefa', 'Gül'])).toBe('Gül');
  });
});
