import { useCallback, useEffect, useState } from 'react';
import { List, ActionPanel, Action, Clipboard, Icon, closeMainWindow } from '@vicinae/api';
import { exec as execCallback } from "node:child_process";
import { promisify } from 'node:util';
import  process  from 'node:process';

const exec = promisify(execCallback);

const getUserEnvironment = async (): Promise<NodeJS.ProcessEnv> => {
    try {
        const systemctlEnv = {
            XDG_RUNTIME_DIR: `/run/user/${process.getuid && process.getuid()}`
        };
        const { stdout } = await exec('/run/current-system/sw/bin/systemctl --user show-environment', { env: systemctlEnv });
        const userEnv = stdout.split('\n').reduce((acc, line) => {
            const [key, ...value] = line.split('=');
            if (key && value.length > 0) {
                acc[key] = value.join('=');
            }
            return acc;
        }, {} as NodeJS.ProcessEnv);
        return { ...process.env, ...userEnv };
    } catch (error) {
        console.warn("Could not get user environment from systemd, falling back to process.env", error);
        return process.env;
    }
};

const typeToScreen = async (text: string) => {
    const env = await getUserEnvironment();
    await closeMainWindow();
    await exec(`wtype ${text}`, { env });
};

const typePassword = async (entry: string) => {
    const env = await getUserEnvironment();
    let proc = await exec(`gopass show --password ${entry}`, { env });
    typeToScreen(proc.stdout);
};

const typeOTP = async (entry: string) => {
    const env = await getUserEnvironment();
    let proc = await exec(`gopass otp -o ${entry}`, { env });
    typeToScreen(proc.stdout);
};

const copyPassword = async (entry: string) => {
    const env = await getUserEnvironment();
    let proc = await exec(`gopass show --password ${entry}`, { env });
    Clipboard.copy(proc.stdout);
    await closeMainWindow();
};

const getPasswords = async () => {
    const env = await getUserEnvironment();
    let proc = await exec('gopass ls --flat', { env });
    return proc.stdout.split('\n');
}

export default function SimpleList() {
    const [passwordList, setPasswordList] = useState<string[]>([]);
    const [loading, setLoading] = useState(false);

    const fetchPasswords = useCallback(async () => {
        setLoading(true);
        const passwords = await getPasswords();
        setPasswordList(passwords);
        setLoading(false);
    }, []);

    useEffect(() => {
        fetchPasswords();
    }, []);

    const handleTypePw = useCallback(async (pass: string) => {
        setLoading(true);
        await typePassword(pass);
        setLoading(false);
    }, []);

    const handleTypeOtp = useCallback(async (pass: string) => {
        setLoading(true);
        await typeOTP(pass);
        setLoading(false);
    }, []);

    const handleCopyPw = useCallback(async (pass: string) => {
        setLoading(true);
        await copyPassword(pass);
        setLoading(false);
    }, []);

	return (
		<List searchBarPlaceholder='Search passwords...' isLoading={loading}>
			<List.Section title={'Gopass passwords'}>
				{passwordList.map((pass, idx) => (
					<List.Item 
						key={idx} 
						title={pass} 
						actions={
							<ActionPanel>
								<Action title="Type password" icon={Icon.Key} onAction={() => handleTypePw(pass)} />
								<Action title="Type OTP" icon={Icon.Phone} onAction={() => handleTypeOtp(pass)} />
								<Action title="Copy password" icon={Icon.Clipboard} onAction={() => handleCopyPw(pass)} />
							</ActionPanel>
						}
					/>
				))}
			</List.Section>
		</List>
	);
}
