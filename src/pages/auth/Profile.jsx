import { useEffect, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import {
  BadgeCheck,
  Calendar,
  Camera,
  ChevronDown,
  Loader2,
  Mail,
  Pencil,
  Phone,
  User,
  Users,
  X,
} from 'lucide-react';
import { getProfile, updateProfile } from '../../services/authService';
import { useAuthStore } from '../../store/authStore';
import { updateProfileSchema } from '../../validations/authSchema';
import { GENDER_OPTIONS } from '../../constant/auth';
import { uploadImageToCloudinary } from '../../utils/cloudinary';
import DatePicker from '../../components/DatePicker';

const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;

function formatReadableDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function toInputDateValue(value) {
  if (!value) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export default function Profile() {
  const queryClient = useQueryClient();
  const fileInputRef = useRef(null);
  const { user: storedUser, isAuthenticated, setUser } = useAuthStore();

  const [isEditing, setIsEditing] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['profile'],
    queryFn: getProfile,
    enabled: isAuthenticated,
  });

  const profile = data?.data || storedUser;

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(updateProfileSchema),
    defaultValues: {
      name: '',
      phone: '',
      dob: '',
      gender: '',
    },
  });

  useEffect(() => {
    if (data?.data) {
      setUser(data.data);
    }
  }, [data, setUser]);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const startEditing = () => {
    reset({
      name: profile?.name || '',
      phone: profile?.phone || '',
      dob: toInputDateValue(profile?.dob),
      gender: profile?.gender || '',
    });
    setSelectedFile(null);
    setPreviewUrl('');
    setIsEditing(true);
  };

  const cancelEditing = () => {
    setIsEditing(false);
    setSelectedFile(null);
    setPreviewUrl('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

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
  };

  const updateMutation = useMutation({
    mutationFn: async ({ payload, file }) => {
      let profileImageUrl = profile?.profile_image || '';
      if (file) {
        profileImageUrl = await uploadImageToCloudinary(file, 'profiles');
      }

      return updateProfile({
        ...payload,
        ...(profileImageUrl ? { profile_image: profileImageUrl } : {}),
      });
    },
    onSuccess: (response) => {
      if (response?.data) {
        setUser(response.data);
        queryClient.setQueryData(['profile'], response);
      }
      queryClient.invalidateQueries({ queryKey: ['users'] });
      toast.success(response?.message || 'Profile updated successfully');
      cancelEditing();
    },
    onError: (err) => {
      toast.error(err?.message || 'Failed to update profile');
    },
  });

  const onSubmit = (values) => {
    updateMutation.mutate({
      payload: {
        name: values.name,
        phone: values.phone,
        dob: values.dob,
        gender: values.gender,
      },
      file: selectedFile,
    });
  };

  const inputClass = (hasError) =>
    `w-full rounded-xl border bg-bg/50 py-2.5 pl-9 pr-3 text-sm text-text placeholder:text-muted/70 transition-all focus:bg-surface focus:outline-none focus:ring-2 ${
      hasError
        ? 'border-danger focus:border-danger focus:ring-danger/20'
        : 'border-border focus:border-primary focus:ring-primary/20'
    }`;

  if (isLoading && !profile) {
    return (
      <section className="flex items-center justify-center rounded-2xl border border-border bg-surface p-8 shadow-sm">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </section>
    );
  }

  if (isError && !profile) {
    return (
      <section className="rounded-2xl border border-border bg-surface p-6 text-center shadow-sm">
        <p className="text-sm text-danger">
          {error?.message || 'Failed to load profile'}
        </p>
      </section>
    );
  }

  const displayedAvatar = previewUrl || profile?.profile_image;

  return (
    <section className="mx-auto w-full max-w-xl rounded-2xl border border-border bg-surface p-7 shadow-sm sm:p-10">
      <div className="mb-7 flex flex-col items-center text-center">
        <div className="relative mb-3.5">
          {isEditing ? (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Change profile photo"
              className="group relative flex h-24 w-24 items-center justify-center overflow-hidden rounded-full border-2 border-dashed border-primary bg-bg"
            >
              {displayedAvatar ? (
                <img
                  src={displayedAvatar}
                  alt={profile?.name || 'Profile'}
                  className="h-full w-full object-cover"
                />
              ) : (
                <User className="h-9 w-9 text-primary" />
              )}
              <span className="absolute inset-0 flex items-center justify-center bg-text/45 opacity-0 transition-opacity group-hover:opacity-100">
                <Camera className="h-5 w-5 text-surface" />
              </span>
            </button>
          ) : displayedAvatar ? (
            <img
              src={displayedAvatar}
              alt={profile?.name || 'Profile'}
              className="h-24 w-24 rounded-full border border-border object-cover"
            />
          ) : (
            <div className="flex h-24 w-24 items-center justify-center rounded-full border border-border bg-bg text-primary">
              <User className="h-9 w-9" />
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleImageChange}
            className="hidden"
          />
        </div>

        <h1 className="text-xl font-bold capitalize text-text">
          {profile?.name || '—'}
        </h1>
        <p className="mt-0.5 text-xs uppercase tracking-wide text-muted">
          {profile?.role || 'user'}
        </p>

        {!isEditing && (
          <button
            type="button"
            onClick={startEditing}
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-text transition-colors hover:border-primary hover:text-primary"
          >
            <Pencil className="h-3.5 w-3.5" />
            Edit Profile
          </button>
        )}
      </div>

      {isEditing ? (
        <form
          onSubmit={handleSubmit(onSubmit)}
          noValidate
          className="space-y-4 border-t border-border pt-5"
        >
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="profile-name"
                className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted"
              >
                Full Name
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                <input
                  id="profile-name"
                  type="text"
                  aria-invalid={errors.name ? 'true' : 'false'}
                  {...register('name')}
                  className={inputClass(errors.name)}
                />
              </div>
              {errors.name && (
                <p className="mt-1 text-xs text-danger">
                  {errors.name.message}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="profile-phone"
                className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted"
              >
                Phone
              </label>
              <div className="relative">
                <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                <input
                  id="profile-phone"
                  type="tel"
                  aria-invalid={errors.phone ? 'true' : 'false'}
                  {...register('phone')}
                  className={inputClass(errors.phone)}
                />
              </div>
              {errors.phone && (
                <p className="mt-1 text-xs text-danger">
                  {errors.phone.message}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="profile-dob"
                className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted"
              >
                Date of Birth
              </label>
              <Controller
                name="dob"
                control={control}
                render={({ field }) => (
                  <DatePicker
                    id="profile-dob"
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
                htmlFor="profile-gender"
                className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted"
              >
                Gender
              </label>
              <div className="relative">
                <select
                  id="profile-gender"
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

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={cancelEditing}
              disabled={updateMutation.isPending}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border px-4 py-2 text-sm font-medium text-muted transition-colors hover:text-text disabled:opacity-60"
            >
              <X className="h-4 w-4" />
              Cancel
            </button>
            <button
              type="submit"
              disabled={updateMutation.isPending}
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2 text-sm font-semibold text-surface transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {updateMutation.isPending && (
                <Loader2 className="h-4 w-4 animate-spin" />
              )}
              {updateMutation.isPending ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      ) : (
        <dl className="space-y-4 border-t border-border pt-5 text-sm">
          <div className="flex items-center justify-between gap-2">
            <dt className="flex items-center gap-2 text-muted">
              <User className="h-4 w-4" /> Name
            </dt>
            <dd className="font-medium capitalize text-text">
              {profile?.name || '—'}
            </dd>
          </div>

          <div className="flex items-center justify-between gap-2">
            <dt className="flex items-center gap-2 text-muted">
              <Mail className="h-4 w-4" /> Email
            </dt>
            <dd className="font-medium text-text">{profile?.email || '—'}</dd>
          </div>

          <div className="flex items-center justify-between gap-2">
            <dt className="flex items-center gap-2 text-muted">
              <Phone className="h-4 w-4" /> Phone
            </dt>
            <dd className="font-medium text-text">{profile?.phone || '—'}</dd>
          </div>

          <div className="flex items-center justify-between gap-2">
            <dt className="flex items-center gap-2 text-muted">
              <Calendar className="h-4 w-4" /> DOB
            </dt>
            <dd className="font-medium text-text">
              {formatReadableDate(profile?.dob)}
            </dd>
          </div>

          <div className="flex items-center justify-between gap-2">
            <dt className="flex items-center gap-2 text-muted">
              <Users className="h-4 w-4" /> Gender
            </dt>
            <dd className="font-medium capitalize text-text">
              {profile?.gender || '—'}
            </dd>
          </div>

          <div className="flex items-center justify-between gap-2">
            <dt className="flex items-center gap-2 text-muted">
              <BadgeCheck className="h-4 w-4" /> Verified
            </dt>
            <dd className="font-medium text-text">
              {profile?.is_verified ? 'Verified' : 'Not Verified'}
            </dd>
          </div>
        </dl>
      )}
    </section>
  );
}
