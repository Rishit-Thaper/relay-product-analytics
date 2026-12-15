'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import FormIssue from '@/shared/components/FormIssue';
import { createProjectSchema } from '../schemas/projects';
import type { CreateProject } from '../schemas/projects';

export default function CreateProjectForm({ onSubmit, error }: { onSubmit: (values: CreateProject) => Promise<void>; error: string }) {
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<CreateProject>({
    resolver: zodResolver(createProjectSchema), mode: 'onBlur', defaultValues: { name: '' },
  });
  return <form onSubmit={handleSubmit(onSubmit)} className="dialog-form" noValidate>
    <label>Project name<input maxLength={80} placeholder="My storefront" {...register('name')} /></label>
    <FormIssue message={errors.name?.message} />
    {error && <p className="notice error" role="alert">{error}</p>}
    <button className="button button-primary" disabled={isSubmitting}>{isSubmitting ? 'Working…' : 'Create project'}</button>
  </form>;
}
