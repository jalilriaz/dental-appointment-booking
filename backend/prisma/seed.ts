import 'dotenv/config';
import { PrismaClient } from '../src/generated/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Starting seed (Clean Production Setup - No Mock Appointments/Patients)...');

  // Clean up in correct order (children before parents)
  await prisma.notificationLog.deleteMany();
  await prisma.recallReminder.deleteMany();
  await prisma.waitlistEntry.deleteMany();
  await prisma.feedback.deleteMany();
  await prisma.prescription.deleteMany();
  await prisma.beforeAfterPhoto.deleteMany();
  await prisma.patientFile.deleteMany();
  await prisma.consentForm.deleteMany();
  await prisma.labOrder.deleteMany();
  await prisma.expense.deleteMany();
  await prisma.dailyClosing.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.payment.deleteMany();
  await prisma.clinicalNote.deleteMany();
  await prisma.appointment.deleteMany();
  await prisma.planChangeLog.deleteMany();
  await prisma.patientTreatment.deleteMany();
  await prisma.doctorLeaveRequest.deleteMany();
  await prisma.doctorService.deleteMany();
  await prisma.doctor.deleteMany();
  await prisma.treatment.deleteMany();
  await prisma.user.deleteMany();
  await prisma.systemSettings.deleteMany();

  console.log('🧹 Cleaned existing data');

  // --- 1. Staff & Admin Accounts Only (No mock patients) ---
  const adminHash = await bcrypt.hash('admin123', 10);
  const staffHash = await bcrypt.hash('staff123', 10);

  const admin = await prisma.user.create({
    data: {
      email: 'admin@elitedental.com',
      phone: '+92-300-0000001',
      password: adminHash,
      name: 'Dr. Admin',
      role: 'ADMIN',
    },
  });
  console.log(`✅ Created Admin: ${admin.email}`);

  const staff1 = await prisma.user.create({
    data: {
      email: 'staff1@elitedental.com',
      phone: '+92-300-0000002',
      password: staffHash,
      name: 'Receptionist Sarah',
      role: 'STAFF',
    },
  });
  console.log(`✅ Created Staff: ${staff1.email}`);

  const docHash = await bcrypt.hash('doctor123', 10);
  const doc1User = await prisma.user.create({
    data: {
      email: 'doctor1@elitedental.com',
      phone: '+92-300-0000003',
      password: docHash,
      name: 'Dr. Sheriyaar',
      role: 'DOCTOR',
      doctorProfile: {
        create: {
          name: 'Dr. Sheriyaar',
          role: 'Chief Dental Surgeon & Head of Implantology',
          pmdcReg: '14820-D',
          qualifications: 'BDS, RDS, FCPS',
          experience: '12+ Years',
          specialty: 'Implantology, Cosmetic Dentistry',
          operatory: 'Chair 1 · Surgical Suite A',
          schedule: 'Mon – Sat: 12:00 PM – 8:00 PM',
          isLead: true,
          isActive: true,
        },
      },
    },
    include: { doctorProfile: true },
  });
  console.log(`✅ Created Doctor 1: ${doc1User.email}`);

  const doc2User = await prisma.user.create({
    data: {
      email: 'doctor2@elitedental.com',
      phone: '+92-300-0000004',
      password: docHash,
      name: 'Dr. Ayesha Khan',
      role: 'DOCTOR',
      doctorProfile: {
        create: {
          name: 'Dr. Ayesha Khan',
          role: 'Consultant Orthodontist',
          pmdcReg: '21540-D',
          qualifications: 'BDS, MDS (Orthodontics)',
          experience: '7+ Years',
          specialty: 'Braces, Aligners & Smile Design',
          operatory: 'Chair 2 · Ortho Suite',
          schedule: 'Mon – Sat: 12:00 PM – 8:00 PM',
          isLead: false,
          isActive: true,
        },
      },
    },
    include: { doctorProfile: true },
  });
  console.log(`✅ Created Doctor 2: ${doc2User.email}`);

  // --- 2. Clinical Treatments Catalog ---
  const treatmentsData = [
    {
      name: 'German Implant Kit',
      price: 80000,
      durationMin: 75,
      isMultiSession: true,
      description: 'Precision German titanium fixture offering exceptional biocompatibility and osseointegration, crowned with custom handcrafted porcelain for long-lasting bite stability and natural aesthetics.',
      instructions: 'Avoid hard foods for 2 weeks. Follow-up in 7 days.',
    },
    {
      name: 'American Implant Kit',
      price: 90000,
      durationMin: 75,
      isMultiSession: true,
      description: 'Advanced American surgical implant engineering featuring patented micro-textured titanium surface, guaranteed lifetime structural warranty, and painless 3D computer-guided sterile placement protocol.',
      instructions: 'Avoid hard foods for 2 weeks. Follow-up in 7 days.',
    },
    {
      name: 'Korean Implant Kit',
      price: 70000,
      durationMin: 75,
      isMultiSession: true,
      description: 'Cost-effective Korean titanium dental implant delivering outstanding clinical durability, rapid bone integration, and seamless aesthetic restoration for permanent missing tooth replacement.',
      instructions: 'Avoid hard foods for 2 weeks. Follow-up in 7 days.',
    },
    {
      name: 'American Whitening Kit',
      price: 22000,
      durationMin: 60,
      description: 'Fast-acting American clinical whitening formula that safely dissolves deep enamel stains, brightening your smile up to six shades in one session.',
      instructions: 'Avoid colored drinks (tea, coffee) for 48 hours.',
    },
    {
      name: 'German Whitening Kit',
      price: 27000,
      durationMin: 60,
      description: 'Gentle and effective German whitening technology formulated with enamel-protecting minerals to prevent tooth sensitivity while delivering vibrant, long-lasting cosmetic smile radiance.',
      instructions: 'Avoid colored drinks (tea, coffee) for 48 hours.',
    },
    {
      name: 'Laser Whitening',
      price: 37000,
      durationMin: 60,
      description: 'State-of-the-art medical laser activation system accelerating specialized whitening gel, dramatically lifting stubborn discolouration up to eight shades in forty-five minutes.',
      instructions: 'Avoid colored drinks for 48 hours. Sensitivity is normal for 24-48 hrs.',
    },
    {
      name: 'Basic Scaling',
      price: 2500,
      durationMin: 45,
      description: 'Standard ultrasonic scaling and gentle prophylactic polishing that effectively removes hardened tartar, plaque deposits, and surface stains to maintain healthy gums.',
    },
    {
      name: 'Deep Scaling',
      price: 5000,
      durationMin: 60,
      description: 'Thorough periodontal root planing and subgingival debridement designed to eliminate deep bacterial pockets, halt gum recession, and restore periodontal tissue health.',
    },
    {
      name: 'Full Mouth Scaling & Polishing',
      price: 7000,
      durationMin: 60,
      description: 'Comprehensive full-mouth ultrasonic scaling combined with high-gloss prophy-jet air polishing and protective fluoride treatment for total freshness and superior oral hygiene.',
    },
    {
      name: 'Single Canal RCT',
      price: 13000,
      durationMin: 60,
      description: 'Gentle single-sitting root canal treatment for anterior teeth using computerized rotary files, sterile irrigation, and bioceramic sealing to relieve tooth pain.',
      instructions: 'Avoid chewing on treated side for 24 hours. Take prescribed painkillers.',
    },
    {
      name: 'Multi Canal RCT',
      price: 22000,
      durationMin: 75,
      isMultiSession: true,
      description: 'Microscopic endodontic therapy for complex multi-rooted molars, meticulously cleaning curved root canals, eliminating deep infection, and preserving your natural molar tooth.',
      instructions: 'Avoid chewing on treated side for 24 hours. Take prescribed painkillers.',
    },
    {
      name: 'Simple Extraction',
      price: 4000,
      durationMin: 45,
      description: 'Gentle and atraumatic removal of damaged or unrestorable visible teeth performed under painless local anesthesia with rapid recovery socket preservation care.',
      instructions: 'Bite on gauze for 30 min. Soft diet for 24 hours.',
    },
    {
      name: 'Surgical Extraction',
      price: 10000,
      durationMin: 60,
      description: 'Precision surgical removal of broken or severely fractured roots below gum line, using delicate sectioning techniques, sterile irrigation, and dissolvable microsutures.',
      instructions: 'Apply ice pack. Soft diet for 48 hours. Take prescribed medications.',
    },
    {
      name: 'Wisdom Tooth Extraction',
      price: 13000,
      durationMin: 75,
      description: 'Specialized surgical extraction of impacted third molars, safely relieving jaw stiffness, swelling, and crowding through modern pain-free techniques and guided recovery.',
      instructions: 'Apply ice pack. Soft diet for 48 hours. Take prescribed medications.',
    },
    {
      name: 'Metal Braces',
      price: 75000,
      durationMin: 60,
      isMultiSession: true,
      description: 'Time-tested high-grade stainless steel orthodontic brackets delivering precise arch realignment, bite correction, and lasting smile symmetry for patients of all ages.',
    },
    {
      name: 'Ceramic Braces',
      price: 110000,
      durationMin: 60,
      isMultiSession: true,
      description: 'Aesthetic tooth-colored ceramic brackets that blend naturally with your teeth, providing powerful bite alignment with enhanced cosmetic discretion throughout orthodontic treatment.',
    },
    {
      name: 'Invisible Aligners',
      price: 230000,
      durationMin: 45,
      isMultiSession: true,
      description: 'Custom 3D-scanned clear removable aligner trays that straighten teeth discreetly without metal wires, allowing effortless brushing and unrestricted daily dietary freedom.',
    },
    {
      name: 'Composite Veneer (per tooth)',
      price: 7000,
      durationMin: 60,
      description: 'Direct composite resin sculpting performed in a single visit, seamlessly correcting chipped enamel, minor gaps, and discoloration for an instant smile makeover.',
    },
    {
      name: 'Porcelain Veneer (per tooth)',
      price: 22000,
      durationMin: 60,
      description: 'Handcrafted ultra-durable porcelain shells custom-bonded to anterior teeth for lifelike optical translucency, stain resistance, and a permanently radiant red-carpet smile.',
    },
    {
      name: 'Lumineers (per tooth)',
      price: 32000,
      durationMin: 60,
      description: 'Ultra-thin contact-lens-like porcelain veneers placed with minimal to zero enamel shaving, preserving natural tooth structure while achieving remarkable cosmetic perfection.',
    },
  ];

  for (const t of treatmentsData) {
    await prisma.treatment.create({
      data: {
        name: t.name,
        price: t.price,
        durationMin: 10,
        description: t.description,
        instructions: t.instructions || null,
        isMultiSession: Boolean((t as { isMultiSession?: boolean }).isMultiSession),
        defaultSessions: 1,
      },
    });
  }
  console.log(`✅ Created ${treatmentsData.length} Treatments`);

  // --- 3. System Settings ---
  await prisma.systemSettings.create({
    data: {
      id: 'settings',
      clinicName: 'Elite Dental Centre',
      workDayStart: '12:00',
      workDayEnd: '20:00',
      slotDurationMin: 10,
    },
  });
  console.log('✅ Created System Settings');

  // --- 4. Sample Patients & Appointments for Multi-Doctor Isolation Testing ---
  const firstTreatment = await prisma.treatment.findFirst({ orderBy: { price: 'asc' } });
  if (firstTreatment && doc1User.doctorProfile && doc2User.doctorProfile) {
    const patientA = await prisma.user.create({
      data: {
        name: 'Patient Alpha (Dr. Sheriyaar)',
        phone: '+923001000001',
        role: 'PATIENT',
        patientCode: 1001,
        primaryDoctorId: doc1User.doctorProfile.id,
      },
    });
    const patientB = await prisma.user.create({
      data: {
        name: 'Patient Beta (Dr. Ayesha)',
        phone: '+923001000002',
        role: 'PATIENT',
        patientCode: 1002,
        primaryDoctorId: doc2User.doctorProfile.id,
      },
    });

    const tomorrowStart = new Date();
    tomorrowStart.setDate(tomorrowStart.getDate() + 1);
    tomorrowStart.setHours(14, 0, 0, 0);
    const tomorrowEnd = new Date(tomorrowStart.getTime() + 45 * 60000);

    await prisma.appointment.create({
      data: {
        patientId: patientA.id,
        treatmentId: firstTreatment.id,
        doctorId: doc1User.doctorProfile.id,
        startTime: tomorrowStart,
        endTime: tomorrowEnd,
        status: 'SCHEDULED',
        price: firstTreatment.price,
      },
    });
    await prisma.appointment.create({
      data: {
        patientId: patientB.id,
        treatmentId: firstTreatment.id,
        doctorId: doc2User.doctorProfile.id,
        startTime: tomorrowStart,
        endTime: tomorrowEnd,
        status: 'SCHEDULED',
        price: firstTreatment.price,
      },
    });
    console.log('✅ Created 2 isolated sample patients & appointments (1 per doctor)');
  }

  console.log('\n🎉 Seeding completed successfully!\n');
  console.log('Login credentials:');
  console.log('  Admin:    admin@elitedental.com / admin123');
  console.log('  Staff:    staff1@elitedental.com / staff123');
  console.log('  Doctor 1: doctor1@elitedental.com / doctor123');
  console.log('  Doctor 2: doctor2@elitedental.com / doctor123');
}

main()
  .catch((e) => {
    console.error('❌ Seeding failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
