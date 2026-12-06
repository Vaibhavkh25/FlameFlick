// FlameFlick — "Account" section on the profile page
import { ChangePasswordForm, ProfileDetailsForm } from './AccountForms';

export default function AccountSection() {
    return (
        <>
            <div className="section-head">
                <h2>Account</h2>
            </div>
            <ProfileDetailsForm />
            <ChangePasswordForm />
        </>
    );
}
