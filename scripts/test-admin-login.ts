import "dotenv/config";
import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { verifyPassword } from "better-auth/crypto";
import { PrismaClient } from "../generated/prisma/client";

const connectionString = process.env.DATABASE_URL?.trim();
if (!connectionString) {
    console.error("❌ DATABASE_URL manquante dans l'environnement.");
    process.exit(1);
}

const pool = new Pool({ connectionString, max: 2 });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

async function testAdminLogin() {
    const email =
        process.env.ADMIN_TEST_EMAIL ||
        process.env.ADMIN_INITIAL_EMAIL ||
        "cism-ch@hbc-logistique.fr";
    const password =
        process.env.ADMIN_TEST_PASSWORD ||
        process.env.ADMIN_INITIAL_PASSWORD ||
        process.env.SEED_ADMIN_PASSWORD ||
        "test-password-from-env";

    console.log("======================================================");
    console.log("🧪 TEST DE CONNEXION DU COMPTE ADMINISTRATEUR");
    console.log("======================================================");
    console.log(`📧 Email testé     : ${email}`);
    console.log(`🔑 Mot de passe    : ${password.substring(0, 3)}••••••••••••`);

    try {
        console.log(
            "\n1️⃣ Recherche de l'utilisateur dans la base de données..."
        );
        const user = await prisma.user.findUnique({
            where: { email },
            include: {
                accounts: true,
                sessions: {
                    orderBy: { createdAt: "desc" },
                    take: 1,
                },
            },
        });

        if (!user) {
            console.error("❌ Utilisateur introuvable en base de données !");
            process.exit(1);
        }

        console.log("✅ Utilisateur trouvé :");
        console.log(`   - ID       : ${user.id}`);
        console.log(`   - Nom      : ${user.name}`);
        console.log(`   - Email    : ${user.email}`);
        console.log(`   - Rôle     : ${user.role}`);
        console.log(`   - Vérifié  : ${user.emailVerified}`);

        if (user.role !== "admin") {
            console.error(
                `❌ ÉCHEC : Le rôle de l'utilisateur est '${user.role}' au lieu de 'admin' !`
            );
            process.exit(1);
        }
        console.log(
            "✅ Contrôle de rôle validé : l'utilisateur a bien les privilèges 'admin'."
        );

        console.log(
            "\n2️⃣ Vérification du compte d'authentification (Account)..."
        );
        const account = user.accounts.find(
            (a) => a.providerId === "credential"
        );

        if (!account || !account.password) {
            console.error(
                "❌ Aucun compte 'credential' avec mot de passe haché trouvé !"
            );
            process.exit(1);
        }

        console.log("✅ Compte 'credential' trouvé.");
        console.log(`   - Provider : ${account.providerId}`);
        console.log(`   - Hash DB  : ${account.password.substring(0, 15)}...`);

        console.log("\n3️⃣ Test cryptographique du mot de passe...");
        const isMatch = await verifyPassword({
            hash: account.password,
            password,
        });

        if (!isMatch) {
            console.error(
                "❌ ÉCHEC : Le mot de passe ne correspond pas au hash en base !"
            );
            process.exit(1);
        }

        console.log(
            "✅ Succès cryptographique : Le mot de passe est parfaitement valide !"
        );

        console.log("\n4️⃣ Test de sécurité négatif (faux mot de passe)...");
        const isWrongRejected = !(await verifyPassword({
            hash: account.password,
            password: "MauvaisMotDePasse123!",
        }));

        if (isWrongRejected) {
            console.log(
                "✅ Sécurité confirmée : un mot de passe erroné est bien rejeté."
            );
        } else {
            console.error(
                "❌ Anomalie : le mot de passe erroné a été accepté !"
            );
            process.exit(1);
        }

        console.log("\n5️⃣ État des sessions de l'administrateur...");
        const activeSessions = await prisma.session.count({
            where: {
                userId: user.id,
                expiresAt: { gt: new Date() },
            },
        });
        console.log(
            `ℹ️ Sessions actives en base pour cet administrateur : ${activeSessions}`
        );

        console.log("\n======================================================");
        console.log(
            "🎉 RÉSULTAT DU TEST : CONNEXION ADMIN 100% FONCTIONNELLE !"
        );
        console.log("======================================================");
        console.log(
            "L'administrateur peut se connecter sur http://localhost:3000/admin/login"
        );
        console.log(`Identifiant : ${email}`);
        console.log("Mot de passe : [masqué pour sécurité]");
        console.log("======================================================\n");
    } catch (error) {
        console.error("❌ Erreur inattendue lors du test :", error);
        process.exit(1);
    } finally {
        await prisma.$disconnect();
        await pool.end();
    }
}

void testAdminLogin();
