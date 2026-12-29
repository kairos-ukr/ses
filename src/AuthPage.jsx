import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { FaArrowRight, FaCheck, FaEye, FaEyeSlash, FaUserPlus } from "./ui/icons";
import { T, Btn, Spinner } from "./ui";
import SolarHouse from "./ui/SolarHouse";

import logoImg from './logo.webp'; // логотип: зменшений, у форматі WebP

// Ініціалізація клієнта Supabase
import { supabase, AUTH_LINK_ERROR } from './supabaseClient';
import { useAuth } from './AuthProvider';

// Компонент поля вводу
const InputField = ({ label, name, type, value, onChange, disabled, required = true, minLength, autoComplete, children }) => (
  <label className="block">
    <span className={T.label}>{label}</span>
    <span className="relative block mt-1.5">
      <input type={type} name={name} value={value} onChange={onChange} required={required} disabled={disabled} minLength={minLength}
        autoComplete={autoComplete} className={`${T.input} !h-11 ${children ? '!pr-12' : ''}`} />
      {children}
    </span>
  </label>
);

/** Око в полі пароля */
const Eye = ({ on, onClick }) => (
  <button type="button" onClick={onClick} aria-label={on ? 'Сховати пароль' : 'Показати пароль'}
    className="absolute right-1 top-1/2 -translate-y-1/2 w-9 h-9 inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-indigo-700">
    {on ? <FaEyeSlash size={15} /> : <FaEye size={15} />}
  </button>
);

const NOTE = {
  warn: 'bg-amber-50 border-amber-200 text-amber-800',
  bad: 'bg-rose-50 border-rose-200 text-rose-700',
  ok: 'bg-emerald-50 border-emerald-200 text-emerald-800',
};
const Note = ({ tone, children }) => <div role="status" className={`rounded-lg border px-3.5 py-2.5 text-[13.5px] leading-snug ${NOTE[tone]}`}>{children}</div>;

// Компонент перевірки пароля
const PasswordPolicy = ({ password }) => {
    const checks = {
        length: password.length >= 8,
        number: /\d/.test(password),
        specialChar: /[!@#$%^&*(),.?":{}|<>]/.test(password),
    };

    const Requirement = ({ text, met }) => (
        <div className={`flex items-center gap-2 text-[12.5px] ${met ? 'text-emerald-700' : 'text-slate-500'}`}>
            {met ? <FaCheck size={11} /> : <span aria-hidden="true" className="w-[13px] text-center">·</span>}{text}
        </div>
    );

    return (
        <div className="space-y-1">
            <Requirement text="Мінімум 8 символів" met={checks.length} />
            <Requirement text="Містить хоча б одну цифру" met={checks.number} />
            <Requirement text="Містить спецсимвол (!@#...)" met={checks.specialChar} />
        </div>
    );
};


export default function AuthPage() {
  const [isSignIn, setIsSignIn] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [isLoading, setIsLoading] = useState(true); 
  const [formData, setFormData] = useState({
    firstName: "",
    lastName: "",
    email: "",
    password: "",
    confirmPassword: "",
  });
  
  const navigate = useNavigate();
  const { endRecovery } = useAuth();
  // Відкрили протерміноване чи вже використане посилання з листа
  const linkNote = AUTH_LINK_ERROR
    ? 'Посилання для входу вже не дійсне: воно одноразове й діє обмежений час. Попросіть адміністратора створити нове.'
    : '';

  useEffect(() => {
    const checkSession = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (session) {
        navigate("/home");
      } else {
        setIsLoading(false);
      }
    };
    checkSession();
    
    const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_IN' && session) {
        navigate("/home");
      }
    });

    return () => {
      authListener?.subscription.unsubscribe();
    };
  }, [navigate]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData({ ...formData, [name]: value });
    if (error) setError("");
    if (successMessage) setSuccessMessage("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccessMessage("");
    
    if (!isSignIn) {
      if (formData.password !== formData.confirmPassword) {
        setError("Паролі не співпадають.");
        return;
      }
      const passwordIsValid = formData.password.length >= 8 && /\d/.test(formData.password) && /[!@#$%^&*(),.?":{}|<>]/.test(formData.password);
      if (!passwordIsValid) {
        setError("Пароль не відповідає вимогам безпеки.");
        return;
      }
    }
    
    setIsLoading(true);

    try {
      if (!isSignIn) {
        const { data: authData, error: authError } = await supabase.auth.signUp({
          email: formData.email,
          password: formData.password,
        });

        if (authError) throw authError;
        if (!authData.user) throw new Error("Не вдалося створити користувача.");

        const { error: profileError } = await supabase.from("user_site").insert({
          user_id: authData.user.id,
          first_name: formData.firstName,
          last_name: formData.lastName,
          email: formData.email,
        });

        if (profileError) throw profileError;
        setSuccessMessage("Реєстрація успішна! Підтвердіть свою пошту та увійдіть. Доступ до CRM відкриється, коли адміністратор підтвердить ваш акаунт.");
        toggleMode();

      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: formData.email,
          password: formData.password,
        });
        if (signInError) throw signInError;
        // Увійшли своїм паролем — незавершене «новий пароль» у цій вкладці вже ні до чого
        endRecovery?.();
      }
    } catch (err) {
      const errorMessage = err.message || "Сталася невідома помилка.";
      if (errorMessage.includes("User already registered")) {
        setError("Користувач з такою поштою вже існує.");
      } else if (errorMessage.includes("Invalid login credentials")) {
        setError("Невірна пошта або пароль.");
      } else {
        setError(errorMessage);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const toggleMode = () => {
    setIsSignIn(!isSignIn);
    setFormData({ firstName: "", lastName: "", email: "", password: "", confirmPassword: "" });
    setError("");
    setSuccessMessage("");
    setShowPassword(false);
    setShowConfirmPassword(false);
  };
  
  if (isLoading && !error) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center app-bg">
         <img src={logoImg} alt="Завантаження" className="w-14 h-14 object-contain animate-pulse" />
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] bg-white text-slate-800 grid lg:grid-cols-2">
      {/* Ліва половина — лише на комп'ютері */}
      <aside className="hidden lg:flex flex-col justify-center items-center bg-indigo-50 px-12">
        <div className="w-full max-w-[420px]">
          <div className="flex items-center gap-3">
            <img src={logoImg} alt="" className="w-10 h-10 object-contain" />
            <span className="text-[25px] font-bold tracking-[-0.03em] text-slate-900">K-Core</span>
          </div>
          <SolarHouse className="w-full my-7" />
          <p className="text-[27px] leading-tight font-bold tracking-[-0.03em] text-slate-900">Сонячні станції</p>
          <p className="mt-2 text-[14.5px] text-slate-600">Продажі, матеріали та монтаж в одному просторі</p>
        </div>
      </aside>

      <main className="flex flex-col justify-center items-center px-5 py-8">
        <div className="w-full max-w-[400px]">
          <img src={logoImg} alt="K-Core" className="lg:hidden w-12 h-12 object-contain mb-5" />
          <h1 className={T.h1}>{isSignIn ? 'Вхід у K-Core' : 'Реєстрація'}</h1>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {linkNote && isSignIn && !error && !successMessage && <Note tone="warn">{linkNote}</Note>}
            {error && <Note tone="bad">{error}</Note>}
            {successMessage && <Note tone="ok">{successMessage}</Note>}

            {!isSignIn && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <InputField label="Ім'я" name="firstName" type="text" autoComplete="given-name" value={formData.firstName} onChange={handleChange} disabled={isLoading} />
                <InputField label="Прізвище" name="lastName" type="text" autoComplete="family-name" value={formData.lastName} onChange={handleChange} disabled={isLoading} />
              </div>
            )}

            <InputField label="Електронна пошта" name="email" type="email" autoComplete="email" value={formData.email} onChange={handleChange} disabled={isLoading} />
            <InputField label="Пароль" name="password" type={showPassword ? 'text' : 'password'} autoComplete={isSignIn ? 'current-password' : 'new-password'} value={formData.password} onChange={handleChange} disabled={isLoading} minLength={8}>
              <Eye on={showPassword} onClick={() => setShowPassword(!showPassword)} />
            </InputField>

            {!isSignIn && (
              <>
                <InputField label="Пароль ще раз" name="confirmPassword" type={showConfirmPassword ? 'text' : 'password'} autoComplete="new-password" value={formData.confirmPassword} onChange={handleChange} disabled={isLoading} minLength={8}>
                  <Eye on={showConfirmPassword} onClick={() => setShowConfirmPassword(!showConfirmPassword)} />
                </InputField>
                <PasswordPolicy password={formData.password} />
              </>
            )}

            {isSignIn && (
              <label className="flex items-center gap-2.5 min-h-[32px] w-fit text-[13.5px] text-slate-700 cursor-pointer">
                <input type="checkbox" className="h-4 w-4 accent-indigo-600" /> Запам'ятати мене
              </label>
            )}

            <Btn type="submit" variant="accent" size="lg" className="w-full" disabled={isLoading} icon={isLoading ? undefined : isSignIn ? FaArrowRight : FaUserPlus}>
              {isLoading ? <><Spinner /> Зачекайте…</> : isSignIn ? 'Увійти' : 'Створити акаунт'}
            </Btn>
          </form>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 text-[13.5px] text-slate-500">
            {isSignIn ? 'Вперше тут?' : 'Вже маєте акаунт?'}
            <button type="button" onClick={toggleMode} disabled={isLoading} className={`${T.link} min-h-[36px]`}>
              {isSignIn ? 'Зареєструватися' : 'Увійти'}
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
