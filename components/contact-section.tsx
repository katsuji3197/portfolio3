import GoogleFormsAPIContactForm from '@/components/google-forms-api-contact-form';
import SectionHeader from '@/components/section-header';

export default function ContactSection() {
  return (
    <section className="w-full bg-neutral-900/10 backdrop-blur-xs border-t-[1px] border-neutral-500 py-16 md:py-24">
      <div className="mx-auto flex w-full max-w-[1500px] flex-col gap-10 px-4 sm:px-24 xl:px-48">
        <SectionHeader title="Contact" subtitle="お問い合わせ" />
        <GoogleFormsAPIContactForm />
      </div>
    </section>
  );
}
