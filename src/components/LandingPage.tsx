import { Gift, Heart, Plus } from 'lucide-react';
import { useState } from 'react';

interface LandingPageProps {
  onNavigate: (route: '/login' | '/register') => void;
}

export function LandingPage({ onNavigate }: LandingPageProps) {
  const [donationImgError, setDonationImgError] = useState(false);
  const [volunteerImgError, setVolunteerImgError] = useState(false);

  return (
    <main className="forest-striped-bg relative min-h-screen w-full flex flex-col items-center justify-center px-4 pt-16 pb-12 sm:px-8 sm:py-16 lg:px-12">
      <span className="absolute top-3 right-5 sm:top-4 sm:right-10 text-white font-semibold tracking-[-0.015em] text-lg sm:text-xl">
        Casha
      </span>
      <div className="w-full max-w-[1160px] mx-auto flex flex-col items-center">
        {/* Main Heading */}
        <h1 className="text-center text-white font-semibold tracking-[-0.015em] leading-[1.16] text-[clamp(2.15rem,4.3vw,3.75rem)] text-balance mb-7 sm:mb-8">
          Driven by Purpose,
          <br />
          Powered by People
        </h1>

        {/* Vertically Stacked CTA Buttons */}
        <div className="flex flex-col items-center gap-4 w-full mb-11 sm:mb-14">
          <button
            type="button"
            onClick={() => onNavigate('/login')}
            className="group inline-flex items-center justify-center gap-3 min-w-[205px] sm:min-w-[222px] min-h-[48px] sm:min-h-[52px] px-7 py-2.5 rounded-full bg-gradient-to-b from-[#1CAE44] to-[#0FA232] text-white font-medium text-[17px] sm:text-[19px] shadow-[0_6px_18px_rgba(0,0,0,0.22),inset_0_1px_0_rgba(255,255,255,0.2)] transition-all duration-200 ease-out hover:from-[#22BE4D] hover:to-[#13B339] hover:-translate-y-0.5 hover:shadow-[0_10px_24px_rgba(15,166,50,0.35)] active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8BF285] focus-visible:ring-offset-2 focus-visible:ring-offset-[#064A29] cursor-pointer whitespace-nowrap"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="currentColor"
              className="w-5 h-5 sm:w-[22px] sm:h-[22px] shrink-0 transition-transform duration-200 group-hover:scale-105"
            >
              <circle cx="12" cy="8" r="4" />
              <path d="M4 20c0-3.866 3.582-6.5 8-6.5s8 2.634 8 6.5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1Z" />
            </svg>
            <span>Login</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('/register')}
            className="group inline-flex items-center justify-center gap-2.5 min-w-[268px] sm:min-w-[306px] min-h-[48px] sm:min-h-[52px] px-7 py-2.5 rounded-full bg-gradient-to-b from-[#1D872E] to-[#167A25] border-2 border-[#7FEF79] text-white font-medium text-[15.5px] sm:text-[17px] shadow-[0_0_18px_rgba(127,239,121,0.28),0_6px_16px_rgba(0,0,0,0.22)] transition-all duration-200 ease-out hover:from-[#229835] hover:to-[#1A8A2B] hover:border-[#A5FA9F] hover:-translate-y-0.5 hover:shadow-[0_0_24px_rgba(139,242,133,0.45),0_10px_22px_rgba(0,0,0,0.26)] active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#064A29] cursor-pointer whitespace-nowrap"
          >
            <Plus
              aria-hidden="true"
              strokeWidth={3}
              className="w-4 h-4 sm:w-[18px] sm:h-[18px] shrink-0 transition-transform duration-200 group-hover:rotate-90"
            />
            <span>Create a new account</span>
          </button>
        </div>

        {/* Two Horizontally Aligned Content Cards */}
        <section
          aria-label="Community mission highlights"
          className="w-full grid grid-cols-1 lg:grid-cols-2 gap-6 sm:gap-7"
        >
          {/* First Card */}
          <article className="flex flex-row items-stretch w-full min-h-[188px] sm:min-h-[245px] lg:min-h-[258px] drop-shadow-[0_14px_28px_rgba(0,0,0,0.24)]">
            <div className="w-[54%] sm:w-[55%] shrink-0 rounded-[22px] sm:rounded-[24px] overflow-hidden bg-[#0B5A33]">
              {!donationImgError ? (
                <img
                  src="/src/assets/images/donation_volunteers_enhanced_1795803452248.jpg"
                  alt="Volunteers in blue shirts and masks holding boxes labeled Donate"
                  referrerPolicy="no-referrer"
                  onError={() => setDonationImgError(true)}
                  className="w-full h-full object-cover object-center"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-[#0C5E36] text-white/80 text-sm px-4 text-center">
                  Community Donation Team
                </div>
              )}
            </div>

            <div className="w-[46%] sm:w-[45%] bg-white rounded-[22px] sm:rounded-[24px] flex flex-col justify-center px-4 py-5 sm:px-8 sm:py-7">
              <Heart
                aria-hidden="true"
                strokeWidth={2}
                className="w-8 h-8 sm:w-11 sm:h-11 text-[#25A744] mb-3 sm:mb-4 shrink-0"
              />
              <p className="font-semibold tracking-[-0.015em] leading-[1.18] text-[18px] sm:text-[26px] xl:text-[28px]">
                <span className="block text-[#124630]">Give little,</span>
                <span className="block text-[#299E41]">change a lot.</span>
              </p>
            </div>
          </article>

          {/* Second Card */}
          <article className="flex flex-row items-stretch w-full min-h-[188px] sm:min-h-[245px] lg:min-h-[258px] drop-shadow-[0_14px_28px_rgba(0,0,0,0.24)]">
            <div className="w-[56%] sm:w-[57%] shrink-0 rounded-[22px] sm:rounded-[24px] overflow-hidden bg-[#0B5A33]">
              {!volunteerImgError ? (
                <img
                  src="/src/assets/images/volunteer_hands_fixed_1795803632399.jpg"
                  alt="Smiling volunteer in a green Volunteer shirt holding a paper bag in a donation center"
                  referrerPolicy="no-referrer"
                  onError={() => setVolunteerImgError(true)}
                  className="w-full h-full object-cover object-top"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-[#0C5E36] text-white/80 text-sm px-4 text-center">
                  Community Volunteer
                </div>
              )}
            </div>

            <div className="w-[44%] sm:w-[43%] bg-white rounded-[22px] sm:rounded-[24px] flex flex-col justify-center px-4 py-5 sm:px-8 sm:py-7">
              <Gift
                aria-hidden="true"
                strokeWidth={1.9}
                className="w-8 h-8 sm:w-11 sm:h-11 text-[#25A744] mb-3 sm:mb-4 shrink-0"
              />
              <p className="font-semibold tracking-[-0.015em] leading-[1.18] text-[18px] sm:text-[26px] xl:text-[28px]">
                <span className="block text-[#124630]">Sharing is</span>
                <span className="block text-[#299E41]">caring.</span>
              </p>
            </div>
          </article>
        </section>
      </div>
    </main>
  );
}
