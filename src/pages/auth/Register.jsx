import { useEffect, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  Camera,
  ChevronDown,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  Phone,
  Trash2,
  User,
} from 'lucide-react';
import { registerSchema } from '../../validations/authSchema';
import { registerUser } from '../../services/authService';
import { GENDER_OPTIONS } from '../../constant/auth';
import { uploadImageToCloudinary } from '../../utils/cloudinary';
import DatePicker from '../../components/DatePicker';

const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5MB

export default function Register() {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const {
    register,
    control,
    setValue,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      name: '',
      email: '',
      phone: '',
      dob: '',
      gender: '',
      profile_image: '',
      password: '',
      confirmPassword: '',
    },
  });

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const handleRemoveImage = () => {
    setSelectedFile(null);
    setPreviewUrl('');
    setValue('profile_image', '', { shouldValidate: true });
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const registerMutation = useMutation({
    mutationFn: async ({ payload, file }) => {
      let profileImageUrl = '';
      if (file) {
        profileImageUrl = await uploadImageToCloudinary(file, 'profiles');
      }

      return registerUser({
        ...payload,
        ...(profileImageUrl ? { profile_image: profileImageUrl } : {}),
      });
    },
    onSuccess: (data) => {
      toast.success(data?.message || 'Registration successful');
      reset();
      handleRemoveImage();
      navigate('/login');
    },
    onError: (error) => {
      toast.error(error?.message || 'Registration failed');
    },
  });

  const handleImageChange = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast.error('Please select a valid image file');
      return;
    }

    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      toast.error('Image size must be under 5MB');
      return;
    }

    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setValue('profile_image', file.name, { shouldValidate: true });
  };

  const onSubmit = (values) => {
    const payload = {
      name: values.name,
      email: values.email,
      password: values.password,
      phone: values.phone,
      dob: values.dob,
      gender: values.gender,
    };

    registerMutation.mutate({ payload, file: selectedFile });
  };

  const inputClass = (hasError) =>
    `w-full rounded-xl border bg-bg/50 py-2.5 pl-9 pr-3 text-sm text-text placeholder:text-muted/70 transition-all focus:bg-surface focus:outline-none focus:ring-2 ${
      hasError
        ? 'border-danger focus:border-danger focus:ring-danger/20'
        : 'border-border focus:border-primary focus:ring-primary/20'
    }`;

  return (
    <section className="mx-auto w-full max-w-xl rounded-3xl border border-border bg-surface p-6 shadow-sm sm:p-8">
      <div className="mb-4 text-center">
        <h1 className="text-2xl font-bold tracking-tight text-text">
          Create your account
        </h1>
        <p className="mt-1 text-sm text-muted">
          Fill in your details below to get started
        </p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-3.5">
        {/* Profile Photo Picker */}
        <div className="flex flex-col items-center gap-1.5">
          <div className="relative">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Select profile photo"
              className="group relative flex h-16 w-16 items-center justify-center overflow-hidden rounded-full border-2 border-dashed border-border bg-bg transition-colors hover:border-primary"
            >
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt="Selected profile"
                  className="h-full w-full object-cover"
                />
              ) : (
                <User className="h-6 w-6 text-muted transition-colors group-hover:text-primary" />
              )}
              <span className="absolute inset-0 flex items-center justify-center bg-text/40 opacity-0 transition-opacity group-hover:opacity-100">
                <Camera className="h-4 w-4 text-surface" />
              </span>
            </button>

            {previewUrl && (
              <button
                type="button"
                onClick={handleRemoveImage}
                aria-label="Remove profile photo"
                className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full border border-border bg-surface text-danger shadow-xs transition-colors hover:bg-danger hover:text-surface"
              >
                <Trash2 className="h-2.5 w-2.5" />
              </button>
            )}
          </div>

          <input
            ref={fileInputRef}
            id="register-profile-image"
            type="file"
            accept="image/*"
            onChange={handleImageChange}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="text-xs font-medium text-primary hover:text-primary/80"
          >
            {previewUrl ? 'Change profile photo' : 'Upload profile photo'}
          </button>
          {errors.profile_image && (
            <p className="text-xs text-danger">{errors.profile_image.message}</p>
          )}
        </div>
        {/* Name & Phone */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="register-name"
              className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted"
            >
              Full Name
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                id="register-name"
                type="text"
                autoComplete="name"
                placeholder="Pradeep"
                aria-invalid={errors.name ? 'true' : 'false'}
                {...register('name')}
                className={inputClass(errors.name)}
              />
            </div>
            {errors.name && (
              <p className="mt-1 text-xs text-danger">{errors.name.message}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="register-phone"
              className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted"
            >
              Phone
            </label>
            <div className="relative">
              <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                id="register-phone"
                type="tel"
                autoComplete="tel"
                placeholder="987543210"
                aria-invalid={errors.phone ? 'true' : 'false'}
                {...register('phone')}
                className={inputClass(errors.phone)}
              />
            </div>
            {errors.phone && (
              <p className="mt-1 text-xs text-danger">{errors.phone.message}</p>
            )}
          </div>
        </div>

        {/* Email */}
        <div>
          <label
            htmlFor="register-email"
            className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted"
          >
            Email Address
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              id="register-email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              aria-invalid={errors.email ? 'true' : 'false'}
              {...register('email')}
              className={inputClass(errors.email)}
            />
          </div>
          {errors.email && (
            <p className="mt-1 text-xs text-danger">{errors.email.message}</p>
          )}
        </div>

        {/* DOB & Gender */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="register-dob"
              className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted"
            >
              Date of Birth
            </label>
            <Controller
              name="dob"
              control={control}
              render={({ field }) => (
                <DatePicker
                  id="register-dob"
                  value={field.value}
                  onChange={field.onChange}
                  placeholder="Select DOB"
                  hasError={Boolean(errors.dob)}
                />
              )}
            />
            {errors.dob && (
              <p className="mt-1 text-xs text-danger">{errors.dob.message}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="register-gender"
              className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted"
            >
              Gender
            </label>
            <div className="relative">
              <select
                id="register-gender"
                aria-invalid={errors.gender ? 'true' : 'false'}
                {...register('gender')}
                className={`w-full appearance-none rounded-xl border bg-bg/50 py-2.5 pl-3 pr-9 text-sm text-text transition-all focus:bg-surface focus:outline-none focus:ring-2 ${
                  errors.gender
                    ? 'border-danger focus:border-danger focus:ring-danger/20'
                    : 'border-border focus:border-primary focus:ring-primary/20'
                }`}
              >
                <option value="">Select gender</option>
                {GENDER_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            </div>
            {errors.gender && (
              <p className="mt-1 text-xs text-danger">
                {errors.gender.message}
              </p>
            )}
          </div>
        </div>

        {/* Password & Confirm Password */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="register-password"
              className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted"
            >
              Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                id="register-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Min 6 chars"
                aria-invalid={errors.password ? 'true' : 'false'}
                {...register('password')}
                className={`${inputClass(errors.password)} pr-9`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-text"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
            {errors.password && (
              <p className="mt-1 text-xs text-danger">
                {errors.password.message}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="register-confirm-password"
              className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted"
            >
              Confirm Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                id="register-confirm-password"
                type={showConfirmPassword ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Re-enter password"
                aria-invalid={errors.confirmPassword ? 'true' : 'false'}
                {...register('confirmPassword')}
                className={`${inputClass(errors.confirmPassword)} pr-9`}
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword((prev) => !prev)}
                aria-label={
                  showConfirmPassword
                    ? 'Hide confirm password'
                    : 'Show confirm password'
                }
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-text"
              >
                {showConfirmPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
            {errors.confirmPassword && (
              <p className="mt-1 text-xs text-danger">
                {errors.confirmPassword.message}
              </p>
            )}
          </div>
        </div>

        <button
          type="submit"
          disabled={registerMutation.isPending}
          className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-surface shadow-xs transition-all hover:bg-primary/90 focus:outline-none focus:ring-2 focus:ring-primary/30 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {registerMutation.isPending && (
            <Loader2 className="h-4 w-4 animate-spin" />
          )}
          {registerMutation.isPending ? 'Creating account...' : 'Create Account'}
        </button>
      </form>

      <p className="mt-5 text-center text-sm text-muted">
        Already have an account?{' '}
        <Link
          to="/login"
          className="font-semibold text-primary hover:text-primary/80"
        >
          Sign in
        </Link>
      </p>
    </section>
  );
}
